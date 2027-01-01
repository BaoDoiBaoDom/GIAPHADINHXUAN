import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Copy,
  FileJson,
  Globe,
  History,
  Image as ImageIcon,
  Link2,
  Lock,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag as TagIcon,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AdminRegistryRecord,
  Album,
  AuditLogEntry,
  ChronicleChapter,
  ClanEvent,
  ClanSetting,
  ClanTag,
  EditRequest,
  FullMigrationReport,
  Gender,
  LineageInfo,
  ManagerRegistryRecord,
  Marriage,
  MarriageStatus,
  MediaItem,
  Member,
  MemberPrivatePii,
  ParentRelationType,
  RoleBindingRecord,
  TagAssignment,
  UserAccountRecord,
  UserRoleTier,
  VerificationRequest,
} from '../types/genealogy';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  PRIMARY_OWNER_EMAIL,
  VersionConflictError,
  formatFriendlyCloudError,
} from '../lib/firebase';
import { APPS_SCRIPT_V42_EXPORT_SNIPPET, parseSchemaV42Bundle } from '../utils/importer';
import { formatMarriageStatusLabel } from '../utils/genealogy';
import { getBurialPlaceVariants } from '../utils/x4Tools';
import {
  computeRestoreDryRun,
  formatRoleTierLabel,
} from '../utils/syncEngine';
import {
  sanitizeId,
  validateFlexibleDateText,
  validateLunarDateText,
  validateLunarMemorialDateText,
  validateMemberGraphIntegrity,
  validatePrivatePiiInput,
} from '../utils/validation';
import type { MergePlanResult } from '../utils/phase4Tools';
import { AdminTagsPanel } from './AdminTagsPanel';
import { AdminHealthBackupPanel } from './AdminHealthBackupPanel';
import { AdminLocationHygienePanel } from './AdminLocationHygienePanel';
import { LivingLocationInput } from './LivingLocationInput';
import { LocationPinPickerModal } from './LocationPinPickerModal';
import { AdminTrashAuditPanel } from './AdminTrashAuditPanel';
import { AdminAccountsPanel } from './AdminAccountsPanel';
import { PhotoPickerModal } from './PhotoPickerModal';
import { R2StorageConfigPanel } from './R2StorageConfigPanel';
import { LEGACY_GAS_URL_SETTING_KEY, sanitizeLegacyGasUrl } from '../utils/rbacTools';
import {
  normalizeMediaLinkInput,
  sanitizeImageOrMediaUrl,
  type MediaStorageConfig,
} from '../utils/mediaTools';
import {
  validateMarriageYears,
  type RelativeCreationDraft,
} from '../utils/relationshipEngine';
import {
  autoConvertLunarToSolar,
  autoConvertSolarDeathToLunar,
  autoConvertSolarToLunarText,
  computeRelativeAutoInference,
  findPotentialDuplicateMembers,
  inferDefaultLivingStatus,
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
  type MemberFormFamilyOps,
  type QuickCreatedRelativePayload,
} from '../utils/memberFormTools';
import { SearchableMemberPicker } from './SearchableMemberPicker';

export type AdminModalTab =
  | 'account'
  | 'member'
  | 'tags'
  | 'trash_audit'
  | 'health'
  | 'system'
  | 'migrate'
  | 'deploy';

interface AdminPortalModalProps {
  initialTab: AdminModalTab;
  editingMember: Member | null;
  editingPrivatePii: MemberPrivatePii | null;
  initialRelativeDraft?: RelativeCreationDraft | null;
  storageConfig?: MediaStorageConfig;
  onClearRelativeDraft?: () => void;
  members: Member[];
  marriages: Marriage[];
  tags: ClanTag[];
  tagAssignments: TagAssignment[];
  albums: Album[];
  media: MediaItem[];
  events: ClanEvent[];
  chronicles: ChronicleChapter[];
  settings: ClanSetting[];
  auditLogs: AuditLogEntry[];
  privatePiiMap: Record<string, MemberPrivatePii>;
  lineageMap: Record<string, LineageInfo>;
  user: User | null;
  isAdmin: boolean;
  isManager?: boolean;
  roleTier?: UserRoleTier;
  verifiedMemberId?: string;
  ownPhone?: string;
  verificationRequests?: VerificationRequest[];
  userAccounts?: UserAccountRecord[];
  adminRecords?: AdminRegistryRecord[];
  managerRecords?: ManagerRegistryRecord[];
  roleBindings?: RoleBindingRecord[];
  editRequests: EditRequest[];
  cloudSynced: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSeedCloud: () => Promise<void>;
  onUpdateOwnPhone?: (phone: string) => Promise<void>;
  onSaveRoleBinding?: (binding: RoleBindingRecord, linkedUid?: string) => Promise<void>;
  onDeleteRoleBinding?: (bindingId: string) => Promise<void>;
  onToggleAdminGrant?: (uid: string, email: string, grant: boolean) => Promise<void>;
  onToggleManagerGrant?: (uid: string, email: string, grant: boolean) => Promise<void>;
  onSyncGasAccounts?: () => Promise<{
    syncedBindings: number;
    updatedUsers: number;
    grantedRoles: number;
  }>;
  onSubmitVerificationRequest?: (member: Member, note: string) => Promise<void>;
  onReviewVerificationRequest?: (
    req: VerificationRequest,
    decision: 'approved' | 'rejected' | 'revoked'
  ) => Promise<void>;
  onSaveMember: (
    member: Member,
    pii?: MemberPrivatePii,
    newMarriage?: Marriage,
    removedMarriageIds?: string[],
    familyOps?: MemberFormFamilyOps,
    options?: { forceOverwrite?: boolean; suppressConflictToast?: boolean }
  ) => Promise<void>;
  onReloadLatestData?: () => Promise<void>;
  onDeleteMember: (memberId: string) => Promise<void>;
  onRestoreMember: (memberId: string) => Promise<void>;
  onPurgeMember: (memberId: string) => Promise<void>;
  onRestoreMedia: (mediaId: string) => Promise<void>;
  onPurgeMedia: (mediaId: string) => Promise<void>;
  onRollbackMember: (
    entry: AuditLogEntry,
    force?: boolean
  ) => Promise<{ ok: boolean; conflict?: boolean; message: string }>;
  onExecuteMerge: (plan: MergePlanResult) => Promise<void>;
  onSaveTag: (tag: ClanTag) => Promise<void>;
  onDeleteTag: (tagId: string) => Promise<void>;
  onSaveTagAssignment: (assignment: TagAssignment) => Promise<void>;
  onDeleteTagAssignment: (assignmentId: string) => Promise<void>;
  onSaveSetting: (setting: ClanSetting) => Promise<void>;
  onImportBundle: (bundle: FullMigrationReport, mode: 'merge' | 'replace') => Promise<void>;
  onImportGedcom: (parsed: { members: Member[]; marriages: Marriage[] }) => Promise<void>;
  onReviewEditRequest: (requestId: string, status: 'approved' | 'rejected') => Promise<void>;
}

export const AdminPortalModal: React.FC<AdminPortalModalProps> = ({
  initialTab,
  editingMember,
  editingPrivatePii,
  initialRelativeDraft,
  storageConfig,
  onClearRelativeDraft,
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
  privatePiiMap,
  lineageMap,
  user,
  isAdmin,
  isManager = false,
  roleTier,
  verifiedMemberId,
  ownPhone = '',
  verificationRequests = [],
  userAccounts = [],
  adminRecords = [],
  managerRecords = [],
  roleBindings = [],
  editRequests,
  cloudSynced,
  onClose,
  onSignIn,
  onSignOut,
  onSeedCloud,
  onUpdateOwnPhone,
  onSaveRoleBinding,
  onDeleteRoleBinding,
  onToggleAdminGrant,
  onToggleManagerGrant,
  onSyncGasAccounts,
  onSubmitVerificationRequest,
  onReviewVerificationRequest,
  onSaveMember,
  onReloadLatestData,
  onDeleteMember,
  onRestoreMember,
  onPurgeMember,
  onRestoreMedia,
  onPurgeMedia,
  onRollbackMember,
  onExecuteMerge,
  onSaveTag,
  onDeleteTag,
  onSaveTagAssignment,
  onDeleteTagAssignment,
  onSaveSetting,
  onImportBundle,
  onImportGedcom,
  onReviewEditRequest,
}) => {
  const normalizeTab = (t: AdminModalTab): AdminModalTab =>
    t === 'migrate' || t === 'deploy' ? 'system' : t;
  const [tab, setTab] = useState<AdminModalTab>(() => normalizeTab(initialTab));
  const [systemSubView, setSystemSubView] = useState<'config' | 'migrate' | 'deploy'>(() =>
    initialTab === 'migrate' ? 'migrate' : initialTab === 'deploy' ? 'deploy' : 'config'
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [confirmDeleteMember, setConfirmDeleteMember] = useState(false);
  const [ownPhoneDraft, setOwnPhoneDraft] = useState(ownPhone);
  useEffect(() => {
    setOwnPhoneDraft(ownPhone);
  }, [ownPhone]);

  // Admin-only System Config (CauHinh) drafts
  const [clanTitleDraft, setClanTitleDraft] = useState(
    settings.find((s) => s.key === 'TenDongHo')?.value ?? 'Dòng họ Đinh Xuân'
  );
  const [taglineDraft, setTaglineDraft] = useState(
    settings.find((s) => s.key === 'KhauHieu')?.value ??
      'Cây có gốc, nước có nguồn — Lưu truyền thế thứ muôn đời'
  );
  const [trashDaysDraft, setTrashDaysDraft] = useState(
    settings.find((s) => s.key === 'SoNgayLuuThungRac')?.value ?? '30'
  );
  const [defaultTreeModeDraft, setDefaultTreeModeDraft] = useState<'v1' | 'v2'>(
    settings.find((s) => s.key === 'DefaultTreeMode')?.value === 'v1' ? 'v1' : 'v2'
  );
  const [savingSystemCfg, setSavingSystemCfg] = useState(false);

  const savedLegacyGasUrl = useMemo(
    () =>
      sanitizeLegacyGasUrl(
        settings.find((s) => s.key === LEGACY_GAS_URL_SETTING_KEY)?.value ?? ''
      ),
    [settings]
  );
  const [legacyGasUrlDraft, setLegacyGasUrlDraft] = useState(savedLegacyGasUrl);
  useEffect(() => {
    setLegacyGasUrlDraft(savedLegacyGasUrl);
  }, [savedLegacyGasUrl]);

  // 3-Tier RBAC verification request form state (for signed-in members)
  const [verifyMemberId, setVerifyMemberId] = useState<string>(verifiedMemberId ?? '');
  const [verifyNote, setVerifyNote] = useState<string>('');

  // Full ThanhVien editor state (grouped & smart-assisted)
  const initialOtherUnpacked = unpackOtherNameAndCourtesy(editingMember?.otherName);
  const initialOccUnpacked = unpackAcademicAndOccupation(editingMember?.occupation);
  const initialZaloUnpacked = unpackZaloAndNotes(editingPrivatePii?.internalNotes);
  const initialBirthUnpacked = unpackBirthDateSolarAndLunar(
    editingMember?.birthDate,
    editingMember?.birthYear
  );

  const [id, setId] = useState(editingMember?.id ?? '');
  const [fullName, setFullName] = useState(editingMember?.fullName ?? '');
  const [otherName, setOtherName] = useState(initialOtherUnpacked.otherName);
  const [courtesyName, setCourtesyName] = useState(initialOtherUnpacked.courtesyName);
  const [gender, setGender] = useState<Gender>(editingMember?.gender ?? 'male');
  const [generation, setGeneration] = useState(String(editingMember?.generation ?? 5));
  const [generationOverride, setGenerationOverride] = useState(
    editingMember?.generationOverride ? String(editingMember.generationOverride) : ''
  );
  const [surnameOverride, setSurnameOverride] = useState(editingMember?.surnameOverride ?? '');
  const [branch, setBranch] = useState(editingMember?.branch ?? 'Đinh Xuân');
  const [birthOrder, setBirthOrder] = useState(
    editingMember?.birthOrder ? String(editingMember.birthOrder) : ''
  );
  const [birthDate, setBirthDate] = useState(editingMember?.birthDate ?? '');
  const [birthYear, setBirthYear] = useState(
    editingMember?.birthYear ? String(editingMember.birthYear) : ''
  );
  const [birthInput, setBirthInput] = useState(initialBirthUnpacked.solarText);
  const [birthLunarInput, setBirthLunarInput] = useState(initialBirthUnpacked.lunarText);
  const [birthLunarLeap, setBirthLunarLeap] = useState(initialBirthUnpacked.isLunarLeap);
  const [birthLunarHint, setBirthLunarHint] = useState<string | null>(null);
  const [deathDateSolar, setDeathDateSolar] = useState(editingMember?.deathDateSolar ?? '');
  const [deathYear, setDeathYear] = useState(
    editingMember?.deathYear ? String(editingMember.deathYear) : ''
  );
  const [deathSolarInput, setDeathSolarInput] = useState(
    editingMember?.deathDateSolar || (editingMember?.deathYear ? String(editingMember.deathYear) : '')
  );
  const [autoLunarHint, setAutoLunarHint] = useState<string | null>(null);
  const [isLiving, setIsLiving] = useState(editingMember ? editingMember.isLiving : true);
  const [manualLivingTouched, setManualLivingTouched] = useState(Boolean(editingMember));
  const [livingAutoHint, setLivingAutoHint] = useState<string | null>(null);
  const [lunarMemorialDate, setLunarMemorialDate] = useState(
    editingMember?.lunarMemorialDate ?? ''
  );
  const [isLunarLeapDeath, setIsLunarLeapDeath] = useState(
    Boolean(editingMember?.isLunarLeapDeath)
  );
  const [isClanMemorial, setIsClanMemorial] = useState(Boolean(editingMember?.isClanMemorial));
  const [fatherId, setFatherId] = useState(editingMember?.fatherId ?? '');
  const [motherId, setMotherId] = useState(editingMember?.motherId ?? '');
  const [fatherRelation, setFatherRelation] = useState<ParentRelationType>(
    editingMember?.fatherRelation ?? 'ruot'
  );
  const [motherRelation, setMotherRelation] = useState<ParentRelationType>(
    editingMember?.motherRelation ?? 'ruot'
  );
  const [autoSuggestNotice, setAutoSuggestNotice] = useState<string | null>(null);
  const [manualGenOverride, setManualGenOverride] = useState(
    Boolean(editingMember?.generationOverride)
  );
  const [manualBranchTouched, setManualBranchTouched] = useState(false);
  const [manualBirthOrderTouched, setManualBirthOrderTouched] = useState(
    Boolean(editingMember?.birthOrder)
  );
  const advancedSectionRef = useRef<HTMLDivElement | null>(null);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const formTopRef = useRef<HTMLDivElement | null>(null);
  const piiDirtyRef = useRef(false);
  const [versionConflict, setVersionConflict] = useState<{ message: string } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [reloadingLatest, setReloadingLatest] = useState(false);
  const [spouseId, setSpouseId] = useState('');
  const [pendingRemovedMarriageIds, setPendingRemovedMarriageIds] = useState<string[]>([]);
  const [marriageStatus, setMarriageStatus] = useState<MarriageStatus>('married');
  const [marriageYear, setMarriageYear] = useState('');

  // Smart Children linking & Inline quick-create states
  const [pendingLinkedChildIds, setPendingLinkedChildIds] = useState<string[]>([]);
  const [pendingUnlinkedChildIds, setPendingUnlinkedChildIds] = useState<string[]>([]);
  const [quickFatherOpen, setQuickFatherOpen] = useState(false);
  const [quickFatherName, setQuickFatherName] = useState('');
  const [quickFatherBirthYear, setQuickFatherBirthYear] = useState('');
  const [quickFatherLiving, setQuickFatherLiving] = useState(true);
  const [quickMotherOpen, setQuickMotherOpen] = useState(false);
  const [quickMotherName, setQuickMotherName] = useState('');
  const [quickMotherBirthYear, setQuickMotherBirthYear] = useState('');
  const [quickMotherLiving, setQuickMotherLiving] = useState(true);
  const [quickSpouseOpen, setQuickSpouseOpen] = useState(false);
  const [quickSpouseName, setQuickSpouseName] = useState('');
  const [quickSpouseBirthYear, setQuickSpouseBirthYear] = useState('');
  const [quickSpouseLiving, setQuickSpouseLiving] = useState(true);
  const [quickChildOpen, setQuickChildOpen] = useState(false);
  const [quickChildName, setQuickChildName] = useState('');
  const [quickChildGender, setQuickChildGender] = useState<Gender>('male');
  const [quickChildBirthYear, setQuickChildBirthYear] = useState('');
  const [quickChildLiving, setQuickChildLiving] = useState(true);
  const [queuedQuickChildren, setQueuedQuickChildren] = useState<
    Array<{
      tempId: string;
      fullName: string;
      gender: Gender;
      birthYear?: number;
      isLiving: boolean;
    }>
  >([]);

  const [hometown, setHometown] = useState(editingMember?.hometown ?? '');
  const [birthPlace, setBirthPlace] = useState(editingMember?.birthPlace ?? '');
  const [province, setProvince] = useState(editingMember?.province ?? '');
  const [burialPlace, setBurialPlace] = useState(editingMember?.burialPlace ?? '');
  const [academicTitle, setAcademicTitle] = useState(initialOccUnpacked.academicTitle);
  const [occupation, setOccupation] = useState(initialOccUnpacked.occupation);
  const [careerHistory, setCareerHistory] = useState(editingMember?.careerHistory ?? '');
  const [biography, setBiography] = useState(editingMember?.biography ?? '');
  const [photoUrl, setPhotoUrl] = useState(editingMember?.photoUrl ?? '');
  const [familyCoverUrl, setFamilyCoverUrl] = useState(editingMember?.familyCoverUrl ?? '');
  const [photoPickerTarget, setPhotoPickerTarget] = useState<'avatar' | 'cover' | null>(null);
  const [photoPickerInitialTab, setPhotoPickerInitialTab] = useState<'upload' | 'library'>('upload');
  const [locationPickerTarget, setLocationPickerTarget] = useState<'living' | 'burial' | null>(null);
  const openPhotoPicker = (target: 'avatar' | 'cover', initialTab: 'upload' | 'library') => {
    setPhotoPickerInitialTab(initialTab);
    setPhotoPickerTarget(target);
  };

  // Strictly isolated PII state (/members/{id}/private/pii)
  const [phone, setPhone] = useState(editingPrivatePii?.phone ?? '');
  const [zalo, setZalo] = useState(initialZaloUnpacked.zalo);
  const [zaloSameAsPhone, setZaloSameAsPhone] = useState(
    Boolean(editingPrivatePii?.phone && initialZaloUnpacked.zalo === editingPrivatePii?.phone)
  );
  const [email, setEmail] = useState(editingPrivatePii?.email ?? '');
  const [cccd, setCccd] = useState(editingPrivatePii?.cccd ?? '');
  const [detailedAddress, setDetailedAddress] = useState(
    editingPrivatePii?.detailedAddress ?? ''
  );
  const [internalNotes, setInternalNotes] = useState(initialZaloUnpacked.notes);

  // Collapsible secondary sections (Tier 2 & Advanced)
  const [openSections, setOpenSections] = useState<{
    identityExtra: boolean;
    geoBurial: boolean;
    mediaBio: boolean;
    privatePii: boolean;
    advanced: boolean;
  }>({
    identityExtra: false,
    geoBurial: false,
    mediaBio: false,
    privatePii: false,
    advanced: false,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Sync form state whenever editingMember updates
  useEffect(() => {
    const unpackedOther = unpackOtherNameAndCourtesy(editingMember?.otherName);
    const unpackedOcc = unpackAcademicAndOccupation(editingMember?.occupation);
    const unpackedBirth = unpackBirthDateSolarAndLunar(
      editingMember?.birthDate,
      editingMember?.birthYear
    );
    piiDirtyRef.current = false;
    setId(editingMember?.id ?? '');
    setFullName(editingMember?.fullName ?? '');
    setOtherName(unpackedOther.otherName);
    setCourtesyName(unpackedOther.courtesyName);
    setGender(editingMember?.gender ?? 'male');
    setGeneration(String(editingMember?.generationOverride ?? editingMember?.generation ?? 1));
    setGenerationOverride(
      editingMember?.generationOverride ? String(editingMember.generationOverride) : ''
    );
    setManualGenOverride(Boolean(editingMember?.generationOverride));
    setManualBranchTouched(false);
    setManualBirthOrderTouched(Boolean(editingMember?.birthOrder));
    setSurnameOverride(editingMember?.surnameOverride ?? '');
    setBranch(editingMember?.branch ?? 'Đinh Xuân');
    setBirthOrder(editingMember?.birthOrder ? String(editingMember.birthOrder) : '');
    setBirthDate(editingMember?.birthDate ?? '');
    setBirthYear(editingMember?.birthYear ? String(editingMember.birthYear) : '');
    setBirthInput(unpackedBirth.solarText);
    setBirthLunarInput(unpackedBirth.lunarText);
    setBirthLunarLeap(unpackedBirth.isLunarLeap);
    setBirthLunarHint(null);
    setDeathDateSolar(editingMember?.deathDateSolar ?? '');
    setDeathYear(editingMember?.deathYear ? String(editingMember.deathYear) : '');
    setDeathSolarInput(
      editingMember?.deathDateSolar || (editingMember?.deathYear ? String(editingMember.deathYear) : '')
    );
    setAutoLunarHint(null);
    setIsLiving(editingMember ? editingMember.isLiving : true);
    setManualLivingTouched(Boolean(editingMember));
    setLivingAutoHint(null);
    setLunarMemorialDate(editingMember?.lunarMemorialDate ?? '');
    setIsLunarLeapDeath(Boolean(editingMember?.isLunarLeapDeath));
    setIsClanMemorial(Boolean(editingMember?.isClanMemorial));
    setFatherId(editingMember?.fatherId ?? '');
    setMotherId(editingMember?.motherId ?? '');
    setFatherRelation(editingMember?.fatherRelation ?? 'ruot');
    setMotherRelation(editingMember?.motherRelation ?? 'ruot');
    setAutoSuggestNotice(null);
    setSpouseId('');
    setPendingRemovedMarriageIds([]);
    setPendingLinkedChildIds([]);
    setPendingUnlinkedChildIds([]);
    setQuickFatherOpen(false);
    setQuickFatherName('');
    setQuickFatherBirthYear('');
    setQuickFatherLiving(true);
    setQuickMotherOpen(false);
    setQuickMotherName('');
    setQuickMotherBirthYear('');
    setQuickMotherLiving(true);
    setQuickSpouseOpen(false);
    setQuickSpouseName('');
    setQuickSpouseBirthYear('');
    setQuickSpouseLiving(true);
    setQuickChildOpen(false);
    setQuickChildName('');
    setQuickChildGender('male');
    setQuickChildBirthYear('');
    setQuickChildLiving(true);
    setQueuedQuickChildren([]);
    setMarriageStatus('married');
    setMarriageYear('');
    setHometown(editingMember?.hometown ?? '');
    setBirthPlace(editingMember?.birthPlace ?? '');
    setProvince(editingMember?.province ?? '');
    setBurialPlace(editingMember?.burialPlace ?? '');
    setAcademicTitle(unpackedOcc.academicTitle);
    setOccupation(unpackedOcc.occupation);
    setCareerHistory(editingMember?.careerHistory ?? '');
    setBiography(editingMember?.biography ?? '');
    setPhotoUrl(editingMember?.photoUrl ?? '');
    setFamilyCoverUrl(editingMember?.familyCoverUrl ?? '');
    setFormErrors({});
    setVersionConflict(null);
    setConfirmDiscard(false);
    setConfirmDeleteMember(false);
  }, [editingMember]);

  // Apply prefilled relative creation draft when creating a relative directly from a member profile
  useEffect(() => {
    if (!editingMember && initialRelativeDraft) {
      piiDirtyRef.current = false;
      setTab('member');
      setId('');
      setFullName('');
      setOtherName('');
      setCourtesyName('');
      setGender(initialRelativeDraft.suggestedGender);
      setGeneration(String(initialRelativeDraft.suggestedGeneration));
      setGenerationOverride('');
      setManualGenOverride(false);
      setManualBranchTouched(false);
      setManualBirthOrderTouched(false);
      setSurnameOverride('');
      setBranch(initialRelativeDraft.suggestedBranch || 'Đinh Xuân');
      setBirthOrder(
        initialRelativeDraft.suggestedBirthOrder
          ? String(initialRelativeDraft.suggestedBirthOrder)
          : ''
      );
      setBirthInput('');
      setBirthLunarInput('');
      setBirthLunarLeap(false);
      setBirthLunarHint(null);
      setBirthDate('');
      setBirthYear('');
      setDeathSolarInput('');
      setDeathDateSolar('');
      setDeathYear('');
      setLunarMemorialDate('');
      setIsLunarLeapDeath(false);
      setIsClanMemorial(false);
      setAutoLunarHint(null);
      setFatherId(initialRelativeDraft.suggestedFatherId ?? '');
      setMotherId(initialRelativeDraft.suggestedMotherId ?? '');
      setFatherRelation('ruot');
      setMotherRelation('ruot');
      setSpouseId(initialRelativeDraft.suggestedSpouseId ?? '');
      setPendingRemovedMarriageIds([]);
      setPendingLinkedChildIds([]);
      setPendingUnlinkedChildIds([]);
      setQueuedQuickChildren([]);
      setMarriageStatus('married');
      setMarriageYear('');
      setPhotoUrl('');
      setFamilyCoverUrl('');
      setFormErrors({});
      setVersionConflict(null);
      setConfirmDiscard(false);

      // Smart default Living/Deceased inference from linked historical relatives
      const memberLookup = new Map(members.map((m) => [m.id, m]));
      const inferredLiving = inferDefaultLivingStatus({
        father: initialRelativeDraft.suggestedFatherId
          ? memberLookup.get(initialRelativeDraft.suggestedFatherId)
          : undefined,
        mother: initialRelativeDraft.suggestedMotherId
          ? memberLookup.get(initialRelativeDraft.suggestedMotherId)
          : undefined,
        spouse: initialRelativeDraft.suggestedSpouseId
          ? memberLookup.get(initialRelativeDraft.suggestedSpouseId)
          : undefined,
        child: initialRelativeDraft.attachAsParentOfId
          ? memberLookup.get(initialRelativeDraft.attachAsParentOfId)
          : undefined,
      });
      setIsLiving(inferredLiving.isLiving);
      setManualLivingTouched(false);
      setLivingAutoHint(inferredLiving.reason ?? null);
    }
  }, [editingMember, initialRelativeDraft, members]);

  useEffect(() => {
    if (piiDirtyRef.current) return;
    const unpackedZalo = unpackZaloAndNotes(editingPrivatePii?.internalNotes);
    setPhone(editingPrivatePii?.phone ?? '');
    setZalo(unpackedZalo.zalo);
    setZaloSameAsPhone(
      Boolean(editingPrivatePii?.phone && unpackedZalo.zalo === editingPrivatePii?.phone)
    );
    setEmail(editingPrivatePii?.email ?? '');
    setCccd(editingPrivatePii?.cccd ?? '');
    setDetailedAddress(editingPrivatePii?.detailedAddress ?? '');
    setInternalNotes(unpackedZalo.notes);
  }, [editingPrivatePii]);

  // Migration / Schema v4.2 full bundle import state
  const [appsScriptUrl, setAppsScriptUrl] = useState('');
  const [rawImportText, setRawImportText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [fetchError, setFetchError] = useState<string | null>(null);

  const importPreview = useMemo(() => {
    if (!rawImportText.trim()) return null;
    return parseSchemaV42Bundle(rawImportText);
  }, [rawImportText]);

  const dryRunDiff = useMemo(() => {
    if (!importPreview) return null;
    return computeRestoreDryRun(
      { members, marriages, media, events },
      {
        members: importPreview.members,
        marriages: importPreview.marriages,
        media: importPreview.media,
        events: importPreview.events,
      },
      importMode
    );
  }, [importPreview, members, marriages, media, events, importMode]);

  const canManage = isAdmin || isManager;
  const effectiveRoleTier: UserRoleTier =
    roleTier ??
    (isAdmin ? 'admin' : isManager ? 'manager' : verifiedMemberId ? 'verified_member' : 'guest');
  const pendingVerificationsCount = useMemo(
    () => verificationRequests.filter((r) => r.status === 'pending').length,
    [verificationRequests]
  );
  const myLatestVerification = useMemo(
    () => (user ? verificationRequests.find((r) => r.uid === user.uid) : undefined),
    [user, verificationRequests]
  );

  const activeMembers = useMemo(
    () => members.filter((m) => !m.isDeleted),
    [members]
  );

  const activeMedia = useMemo(
    () => media.filter((m) => !m.isDeleted),
    [media]
  );

  const trashCount = useMemo(
    () =>
      members.filter((m) => m.isDeleted).length + media.filter((m) => m.isDeleted).length,
    [members, media]
  );

  const retentionDays = useMemo(() => {
    const raw = Number(settings.find((s) => s.key === 'SoNgayLuuThungRac')?.value ?? 30);
    return Number.isFinite(raw) && raw >= 7 ? Math.min(365, Math.round(raw)) : 30;
  }, [settings]);

  const burialPlaceSuggestions = useMemo(
    () => getBurialPlaceVariants(activeMembers).map((v) => v.placeName),
    [activeMembers]
  );

  const branchSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const m of activeMembers) {
      const b = (m.branch ?? '').trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [activeMembers]);

  const existingMemberMarriages = useMemo(() => {
    if (!editingMember) return [];
    const removeSet = new Set(pendingRemovedMarriageIds);
    return marriages
      .filter(
        (mr) =>
          !removeSet.has(mr.id) &&
          (mr.husbandId === editingMember.id || mr.wifeId === editingMember.id)
      )
      .sort((a, b) => (a.order ?? 1) - (b.order ?? 1));
  }, [editingMember, marriages, pendingRemovedMarriageIds]);

  const currentLinkedChildren = useMemo(() => {
    const unlinkSet = new Set(pendingUnlinkedChildIds);
    const base = editingMember
      ? activeMembers.filter(
          (m) =>
            !unlinkSet.has(m.id) &&
            (m.fatherId === editingMember.id || m.motherId === editingMember.id)
        )
      : [];
    const existingIds = new Set(base.map((c) => c.id));
    const added = pendingLinkedChildIds
      .filter((cid) => !existingIds.has(cid))
      .map((cid) => activeMembers.find((m) => m.id === cid))
      .filter((m): m is Member => Boolean(m));
    return [...base, ...added];
  }, [editingMember, activeMembers, pendingLinkedChildIds, pendingUnlinkedChildIds]);

  const existingPartnerIds = useMemo(() => {
    if (!editingMember) return [];
    return existingMemberMarriages.map((mr) =>
      mr.husbandId === editingMember.id ? mr.wifeId : mr.husbandId
    );
  }, [editingMember, existingMemberMarriages]);

  const baseDraftRelationContext = useMemo(() => {
    const effectiveBirthYear =
      birthYear.trim() && /^\d{4}$/.test(birthYear.trim())
        ? Number(birthYear.trim())
        : parseFlexibleDateInput(birthInput).year;
    const effectiveSpouseIds = Array.from(
      new Set([...existingPartnerIds, ...(spouseId ? [spouseId] : [])])
    );
    const effectiveChildIds = Array.from(
      new Set([
        ...currentLinkedChildren.map((c) => c.id),
        ...(!editingMember && initialRelativeDraft?.attachAsParentOfId
          ? [initialRelativeDraft.attachAsParentOfId]
          : []),
      ])
    );
    return {
      subjectId: editingMember?.id,
      subjectFullName: fullName.trim() || editingMember?.fullName,
      subjectSurnameOverride: surnameOverride.trim() || editingMember?.surnameOverride,
      subjectGender: gender,
      subjectGeneration: Number(generationOverride || generation) || undefined,
      subjectBirthYear: effectiveBirthYear,
      subjectBranch: branch.trim() || undefined,
      subjectFatherId: fatherId || undefined,
      subjectMotherId: motherId || undefined,
      subjectSpouseIds: effectiveSpouseIds,
      subjectChildIds: effectiveChildIds,
    };
  }, [
    editingMember,
    fullName,
    surnameOverride,
    gender,
    generationOverride,
    generation,
    birthYear,
    birthInput,
    branch,
    fatherId,
    motherId,
    existingPartnerIds,
    spouseId,
    currentLinkedChildren,
    initialRelativeDraft,
  ]);

  const liveAutoInference = useMemo(
    () =>
      computeRelativeAutoInference({
        fatherId: fatherId || undefined,
        motherId: motherId || undefined,
        spouseId: spouseId || undefined,
        existingSpouseIds: existingPartnerIds,
        linkedChildIds: currentLinkedChildren.map((c) => c.id),
        attachAsParentOfId: !editingMember ? initialRelativeDraft?.attachAsParentOfId : undefined,
        birthYear: birthYear ? Number(birthYear) : undefined,
        editingMemberId: editingMember?.id,
        members: activeMembers,
        marriages,
        lineageMap,
      }),
    [
      fatherId,
      motherId,
      spouseId,
      existingPartnerIds,
      currentLinkedChildren,
      editingMember,
      initialRelativeDraft,
      birthYear,
      activeMembers,
      marriages,
      lineageMap,
    ]
  );

  const applyAutoInferenceFromLinks = (
    overrides: {
      nextFatherId?: string;
      nextMotherId?: string;
      nextSpouseId?: string;
      nextLinkedChildIds?: string[];
      nextBirthYear?: number;
    },
    options?: { silentNotice?: boolean; allowPairedParent?: 'father' | 'mother' }
  ) => {
    const resolvedFather =
      overrides.nextFatherId !== undefined ? overrides.nextFatherId : fatherId;
    const resolvedMother =
      overrides.nextMotherId !== undefined ? overrides.nextMotherId : motherId;
    const resolvedSpouse =
      overrides.nextSpouseId !== undefined ? overrides.nextSpouseId : spouseId;
    const resolvedChildren =
      overrides.nextLinkedChildIds !== undefined
        ? overrides.nextLinkedChildIds
        : currentLinkedChildren.map((c) => c.id);
    const resolvedBirthYear =
      overrides.nextBirthYear !== undefined
        ? overrides.nextBirthYear
        : birthYear
          ? Number(birthYear)
          : undefined;

    const inferred = computeRelativeAutoInference({
      fatherId: resolvedFather || undefined,
      motherId: resolvedMother || undefined,
      spouseId: resolvedSpouse || undefined,
      existingSpouseIds: existingPartnerIds,
      linkedChildIds: resolvedChildren,
      attachAsParentOfId: !editingMember ? initialRelativeDraft?.attachAsParentOfId : undefined,
      birthYear: resolvedBirthYear,
      editingMemberId: editingMember?.id,
      members: activeMembers,
      marriages,
      lineageMap,
    });

    const appliedParts: string[] = [];
    if (!manualGenOverride && inferred.suggestedGeneration !== undefined) {
      setGeneration(String(inferred.suggestedGeneration));
      setGenerationOverride('');
      appliedParts.push(`Đời ${inferred.suggestedGeneration}`);
    }
    if (!manualBranchTouched && inferred.suggestedBranch) {
      setBranch(inferred.suggestedBranch);
      appliedParts.push(inferred.suggestedBranch);
    }
    if (!manualBirthOrderTouched) {
      if (inferred.suggestedBirthOrder !== undefined) {
        setBirthOrder(String(inferred.suggestedBirthOrder));
        appliedParts.push(`Con thứ ${inferred.suggestedBirthOrder}`);
      } else if (!editingMember && !resolvedFather && !resolvedMother) {
        setBirthOrder('');
      }
    }

    if (
      options?.allowPairedParent === 'mother' &&
      inferred.suggestedMotherId &&
      !resolvedMother &&
      !quickMotherName.trim()
    ) {
      setMotherId(inferred.suggestedMotherId);
      appliedParts.push(`Mẹ: ${inferred.suggestedMotherName}`);
    }
    if (
      options?.allowPairedParent === 'father' &&
      inferred.suggestedFatherId &&
      !resolvedFather &&
      !quickFatherName.trim()
    ) {
      setFatherId(inferred.suggestedFatherId);
      appliedParts.push(`Cha: ${inferred.suggestedFatherName}`);
    }

    if (!options?.silentNotice) {
      if (appliedParts.length > 0 && inferred.sourceDescription) {
        setAutoSuggestNotice(
          `Tự nhận diện ${inferred.sourceDescription}: ${appliedParts.join(' · ')}`
        );
      } else if (!inferred.hasLinkedSource) {
        setAutoSuggestNotice(null);
      }
    }
  };

  const handleOpenAdvancedFromCore = () => {
    setOpenSections((prev) => ({ ...prev, advanced: true }));
    window.setTimeout(() => {
      advancedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const handleResetToAutoLineage = () => {
    setManualGenOverride(false);
    setManualBranchTouched(false);
    setGenerationOverride('');
    if (liveAutoInference.suggestedGeneration !== undefined) {
      setGeneration(String(liveAutoInference.suggestedGeneration));
    }
    if (liveAutoInference.suggestedBranch) {
      setBranch(liveAutoInference.suggestedBranch);
    }
    if (liveAutoInference.hasLinkedSource && liveAutoInference.sourceDescription) {
      const parts = [
        liveAutoInference.suggestedGeneration !== undefined
          ? `Đời ${liveAutoInference.suggestedGeneration}`
          : null,
        liveAutoInference.suggestedBranch || null,
      ].filter(Boolean);
      setAutoSuggestNotice(
        `Đã khôi phục tự nhận diện ${liveAutoInference.sourceDescription}: ${parts.join(' · ')}`
      );
    } else {
      setAutoSuggestNotice(null);
    }
  };

  const maybeInferLivingFromLinks = (overrides: {
    nextFatherId?: string;
    nextMotherId?: string;
    nextSpouseId?: string;
    nextChildId?: string;
  }) => {
    if (editingMember || manualLivingTouched) return;
    const fId = overrides.nextFatherId !== undefined ? overrides.nextFatherId : fatherId;
    const mId = overrides.nextMotherId !== undefined ? overrides.nextMotherId : motherId;
    const spId = overrides.nextSpouseId !== undefined ? overrides.nextSpouseId : spouseId;
    const cId =
      overrides.nextChildId ??
      currentLinkedChildren[0]?.id ??
      initialRelativeDraft?.attachAsParentOfId;
    const inferred = inferDefaultLivingStatus({
      father: fId ? activeMembers.find((m) => m.id === fId) : undefined,
      mother: mId ? activeMembers.find((m) => m.id === mId) : undefined,
      spouse: spId ? activeMembers.find((m) => m.id === spId) : undefined,
      child: cId ? activeMembers.find((m) => m.id === cId) : undefined,
    });
    if (!inferred.isLiving) {
      setIsLiving(false);
      setLivingAutoHint(inferred.reason ?? null);
    } else if (!fId && !mId && !spId && !cId) {
      setLivingAutoHint(null);
    }
  };

  const handleBirthInputChange = (val: string) => {
    setBirthInput(val);
    const parsed = parseFlexibleDateInput(val);
    let nextYearNum: number | undefined;
    if (parsed.isFullDate) {
      setBirthDate(parsed.normalizedDate);
      setBirthYear(parsed.year ? String(parsed.year) : '');
      nextYearNum = parsed.year;
      const lunarConverted = autoConvertSolarToLunarText(val);
      if (lunarConverted) {
        setBirthLunarInput(lunarConverted.lunarFull);
        setBirthLunarLeap(lunarConverted.isLeap);
        setBirthLunarHint(
          `Tự đổi Âm lịch: ${lunarConverted.lunarFull}`
        );
      } else {
        setBirthLunarHint(null);
      }
    } else if (/^\d{4}$/.test(val.trim()) && parsed.year) {
      setBirthDate('');
      setBirthYear(String(parsed.year));
      nextYearNum = parsed.year;
      setBirthLunarHint(null);
    } else {
      setBirthDate(val.trim());
      if (parsed.year) {
        setBirthYear(String(parsed.year));
        nextYearNum = parsed.year;
      } else if (!val.trim() && !birthLunarInput.trim()) {
        setBirthYear('');
      }
      setBirthLunarHint(null);
    }
    if (!editingMember && !manualBirthOrderTouched && (fatherId || motherId)) {
      applyAutoInferenceFromLinks({ nextBirthYear: nextYearNum }, { silentNotice: true });
    }
  };

  const handleBirthLunarInputChange = (val: string, leapOverride?: boolean) => {
    const useLeap = leapOverride ?? birthLunarLeap;
    setBirthLunarInput(val);
    const parsed = parseFlexibleLunarInput(val, useLeap);
    if (parsed.isLeap && leapOverride === undefined) {
      setBirthLunarLeap(true);
    }
    const fallbackYear =
      parsed.year ??
      (birthYear.trim() && /^\d{4}$/.test(birthYear.trim()) ? Number(birthYear.trim()) : undefined);

    if (parsed.day && parsed.month && fallbackYear) {
      const solar = autoConvertLunarToSolar(val, {
        isLeap: parsed.isLeap || useLeap,
        fallbackYear,
      });
      if (solar) {
        setBirthInput(solar.solarDate);
        setBirthDate(solar.solarDate);
        setBirthYear(String(solar.solarYear));
        setBirthLunarHint(`Tự đổi Dương lịch: ${solar.solarDate}`);
        if (!editingMember && !manualBirthOrderTouched && (fatherId || motherId)) {
          applyAutoInferenceFromLinks({ nextBirthYear: solar.solarYear }, { silentNotice: true });
        }
        return;
      }
    }
    if (parsed.year && !birthInput.trim()) {
      setBirthYear(String(parsed.year));
      if (!editingMember && !manualBirthOrderTouched && (fatherId || motherId)) {
        applyAutoInferenceFromLinks({ nextBirthYear: parsed.year }, { silentNotice: true });
      }
    } else if (!val.trim() && !birthInput.trim()) {
      setBirthYear('');
    }
    setBirthLunarHint(null);
  };

  const handleDeathSolarInputChange = (val: string) => {
    setDeathSolarInput(val);
    const parsed = parseFlexibleDateInput(val);
    if (parsed.isFullDate) {
      setDeathDateSolar(parsed.normalizedDate);
      setDeathYear(parsed.year ? String(parsed.year) : '');
      const lunar = autoConvertSolarDeathToLunar(val);
      if (lunar) {
        setLunarMemorialDate(lunar.lunarMemorialDate);
        setIsLunarLeapDeath(lunar.isLunarLeapDeath);
        setAutoLunarHint(
          `Tự đổi Âm lịch: ${lunar.lunarMemorialDate}${lunar.isLunarLeapDeath ? ' (Tháng nhuận)' : ''}`
        );
      } else {
        setAutoLunarHint(null);
      }
    } else if (/^\d{4}$/.test(val.trim()) && parsed.year) {
      setDeathDateSolar('');
      setDeathYear(String(parsed.year));
      setAutoLunarHint(null);
    } else {
      setDeathDateSolar(val.trim());
      if (parsed.year) {
        setDeathYear(String(parsed.year));
      } else if (!val.trim() && !lunarMemorialDate.trim()) {
        setDeathYear('');
      }
      setAutoLunarHint(null);
    }
  };

  const handleDeathLunarInputChange = (val: string, leapOverride?: boolean) => {
    const useLeap = leapOverride ?? isLunarLeapDeath;
    setLunarMemorialDate(val);
    const parsed = parseFlexibleLunarInput(val, useLeap);
    if (parsed.isLeap && leapOverride === undefined) {
      setIsLunarLeapDeath(true);
    }
    const fallbackYear =
      parsed.year ??
      (deathYear.trim() && /^\d{4}$/.test(deathYear.trim()) ? Number(deathYear.trim()) : undefined);

    if (parsed.day && parsed.month && fallbackYear) {
      const solar = autoConvertLunarToSolar(val, {
        isLeap: parsed.isLeap || useLeap,
        fallbackYear,
      });
      if (solar) {
        setDeathSolarInput(solar.solarDate);
        setDeathDateSolar(solar.solarDate);
        setDeathYear(String(solar.solarYear));
        setAutoLunarHint(`Tự đổi Dương lịch: ${solar.solarDate}`);
        return;
      }
    }
    if (parsed.year && !deathSolarInput.trim()) {
      setDeathYear(String(parsed.year));
    }
    setAutoLunarHint(null);
  };

  const handleSelectFather = (newFatherId: string) => {
    setFatherId(newFatherId);
    if (newFatherId) {
      setQuickFatherOpen(false);
      setQuickFatherName('');
    }
    applyAutoInferenceFromLinks(
      { nextFatherId: newFatherId },
      { allowPairedParent: newFatherId ? 'mother' : undefined }
    );
    maybeInferLivingFromLinks({ nextFatherId: newFatherId });
  };

  const handleSelectMother = (newMotherId: string) => {
    setMotherId(newMotherId);
    if (newMotherId) {
      setQuickMotherOpen(false);
      setQuickMotherName('');
    }
    applyAutoInferenceFromLinks(
      { nextMotherId: newMotherId },
      { allowPairedParent: newMotherId && !fatherId ? 'father' : undefined }
    );
    maybeInferLivingFromLinks({ nextMotherId: newMotherId });
  };

  const handleSelectSpouse = (newSpouseId: string) => {
    setSpouseId(newSpouseId);
    if (newSpouseId) {
      setQuickSpouseOpen(false);
      setQuickSpouseName('');
    }
    applyAutoInferenceFromLinks({ nextSpouseId: newSpouseId });
    maybeInferLivingFromLinks({ nextSpouseId: newSpouseId });
  };

  const handleLinkExistingChild = (cid: string) => {
    if (!cid) return;
    setPendingUnlinkedChildIds((prev) => prev.filter((x) => x !== cid));
    setPendingLinkedChildIds((prev) => (prev.includes(cid) ? prev : [...prev, cid]));
    const nextChildIds = Array.from(new Set([...currentLinkedChildren.map((c) => c.id), cid]));
    applyAutoInferenceFromLinks({ nextLinkedChildIds: nextChildIds });
    maybeInferLivingFromLinks({ nextChildId: cid });
  };

  const handleUnlinkExistingChild = (childId: string) => {
    if (pendingLinkedChildIds.includes(childId)) {
      setPendingLinkedChildIds((prev) => prev.filter((x) => x !== childId));
    } else {
      setPendingUnlinkedChildIds((prev) =>
        prev.includes(childId) ? prev : [...prev, childId]
      );
    }
    const nextChildIds = currentLinkedChildren
      .map((c) => c.id)
      .filter((idItem) => idItem !== childId);
    applyAutoInferenceFromLinks({ nextLinkedChildIds: nextChildIds });
  };

  const handleAddQuickChildToQueue = () => {
    const trimmed = quickChildName.trim();
    if (trimmed.length < 2) return;
    const byNum = quickChildBirthYear.trim() ? Number(quickChildBirthYear.trim()) : undefined;
    setQueuedQuickChildren((prev) => [
      ...prev,
      {
        tempId: `QC_${Date.now().toString(36)}_${prev.length + 1}`,
        fullName: trimmed,
        gender: quickChildGender,
        birthYear: byNum && Number.isInteger(byNum) ? byNum : undefined,
        isLiving: quickChildLiving,
      },
    ]);
    setQuickChildName('');
    setQuickChildBirthYear('');
    setQuickChildLiving(true);
    setQuickChildOpen(false);
  };

  const canEditPii =
    canManage ||
    (effectiveRoleTier === 'verified_member' &&
      Boolean(editingMember && verifiedMemberId && editingMember.id === verifiedMemberId));

  const potentialDuplicates = useMemo(
    () =>
      findPotentialDuplicateMembers({
        fullName,
        fatherId: fatherId || undefined,
        motherId: motherId || undefined,
        generation: Number(generationOverride || generation) || undefined,
        birthYear: birthYear ? Number(birthYear) : undefined,
        editingMemberId: editingMember?.id,
        members: activeMembers,
      }),
    [fullName, fatherId, motherId, generationOverride, generation, birthYear, editingMember, activeMembers]
  );

  const memberByIdMap = useMemo(
    () => new Map(activeMembers.map((m) => [m.id, m])),
    [activeMembers]
  );

  const isMemberFormDirty = useMemo(() => {
    if (!editingMember) {
      return Boolean(
        fullName.trim() ||
          otherName.trim() ||
          courtesyName.trim() ||
          birthInput.trim() ||
          birthLunarInput.trim() ||
          deathSolarInput.trim() ||
          lunarMemorialDate.trim() ||
          occupation.trim() ||
          academicTitle.trim() ||
          province.trim() ||
          hometown.trim() ||
          birthPlace.trim() ||
          burialPlace.trim() ||
          careerHistory.trim() ||
          biography.trim() ||
          photoUrl.trim() ||
          familyCoverUrl.trim() ||
          quickFatherName.trim() ||
          quickMotherName.trim() ||
          quickSpouseName.trim() ||
          quickChildName.trim() ||
          queuedQuickChildren.length > 0 ||
          phone.trim() ||
          zalo.trim() ||
          email.trim() ||
          cccd.trim() ||
          detailedAddress.trim() ||
          internalNotes.trim()
      );
    }
    const baseOther = unpackOtherNameAndCourtesy(editingMember.otherName);
    const baseOcc = unpackAcademicAndOccupation(editingMember.occupation);
    const baseBirth = unpackBirthDateSolarAndLunar(editingMember.birthDate, editingMember.birthYear);
    return (
      fullName.trim() !== editingMember.fullName.trim() ||
      otherName.trim() !== baseOther.otherName.trim() ||
      courtesyName.trim() !== baseOther.courtesyName.trim() ||
      gender !== editingMember.gender ||
      isLiving !== editingMember.isLiving ||
      birthInput.trim() !== baseBirth.solarText.trim() ||
      birthLunarInput.trim() !== baseBirth.lunarText.trim() ||
      deathSolarInput.trim() !==
        (editingMember.deathDateSolar || (editingMember.deathYear ? String(editingMember.deathYear) : '')) ||
      lunarMemorialDate.trim() !== (editingMember.lunarMemorialDate ?? '').trim() ||
      (fatherId || '') !== (editingMember.fatherId ?? '') ||
      (motherId || '') !== (editingMember.motherId ?? '') ||
      Boolean(spouseId) ||
      pendingRemovedMarriageIds.length > 0 ||
      pendingLinkedChildIds.length > 0 ||
      pendingUnlinkedChildIds.length > 0 ||
      queuedQuickChildren.length > 0 ||
      occupation.trim() !== baseOcc.occupation.trim() ||
      academicTitle.trim() !== baseOcc.academicTitle.trim() ||
      province.trim() !== (editingMember.province ?? '').trim() ||
      burialPlace.trim() !== (editingMember.burialPlace ?? '').trim() ||
      biography.trim() !== (editingMember.biography ?? '').trim() ||
      piiDirtyRef.current
    );
  }, [
    editingMember,
    fullName,
    otherName,
    courtesyName,
    gender,
    isLiving,
    birthInput,
    birthLunarInput,
    deathSolarInput,
    lunarMemorialDate,
    fatherId,
    motherId,
    spouseId,
    pendingRemovedMarriageIds,
    pendingLinkedChildIds,
    pendingUnlinkedChildIds,
    queuedQuickChildren,
    occupation,
    academicTitle,
    province,
    hometown,
    birthPlace,
    burialPlace,
    careerHistory,
    biography,
    photoUrl,
    familyCoverUrl,
    quickFatherName,
    quickMotherName,
    quickSpouseName,
    quickChildName,
    phone,
    zalo,
    email,
    cccd,
    detailedAddress,
    internalNotes,
  ]);

  const scrollFormToTop = () => {
    window.setTimeout(() => {
      if (formTopRef.current) {
        formTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (modalBodyRef.current) {
        modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 30);
  };

  const executeMemberSave = async (
    saveMode: 'close' | 'continue',
    forceOverwrite = false
  ) => {
    const currentYear = new Date().getFullYear();
    const extraErrors: Record<string, string> = {};

    const cleanId = id.trim()
      ? sanitizeId(id.trim())
      : sanitizeId(`DX0${generation}${Date.now().toString(36).slice(-4).toUpperCase()}`);

    const effectiveGen = Number(generationOverride || generation) || 1;
    const cleanBranch = branch.trim() || 'Đinh Xuân';

    // Validate Solar & Lunar Birth / Death dates synchronously with Edit Profile modal
    const birthSolarErr = validateFlexibleDateText(birthInput, 'Ngày / Năm sinh (Dương lịch)');
    if (birthSolarErr) extraErrors.birthInput = birthSolarErr;

    const birthLunarErr = validateLunarDateText(birthLunarInput, 'Ngày sinh (Âm lịch)', {
      allowYearOnly: true,
    });
    if (birthLunarErr) extraErrors.birthLunarInput = birthLunarErr;

    if (!isLiving) {
      const deathSolarErr = validateFlexibleDateText(deathSolarInput, 'Ngày / Năm mất (Dương lịch)');
      if (deathSolarErr) extraErrors.deathSolarInput = deathSolarErr;
      const deathLunarErr = validateLunarMemorialDateText(lunarMemorialDate);
      if (deathLunarErr) extraErrors.lunarMemorialDate = deathLunarErr;
    }

    // Pack Solar & Lunar Birth Date into Firestore-rules-safe birthDate (<= 40 chars) + birthYear
    const packedBirth = packBirthDateSolarAndLunar(birthInput, birthLunarInput, birthLunarLeap);
    const resolvedBirthYear =
      packedBirth.birthYear ??
      (birthYear.trim() && /^\d{4}$/.test(birthYear.trim()) ? Number(birthYear.trim()) : undefined);

    // Resolve Death Date Solar, Death Year & normalized Lunar Memorial (DD/MM ÂL)
    const parsedDeathLunar = parseFlexibleLunarInput(
      !isLiving ? lunarMemorialDate : '',
      !isLiving ? isLunarLeapDeath : false
    );
    const normalizedLunarMemorial = !isLiving
      ? parsedDeathLunar.day && parsedDeathLunar.month
        ? `${String(parsedDeathLunar.day).padStart(2, '0')}/${String(parsedDeathLunar.month).padStart(2, '0')} ÂL`
        : lunarMemorialDate.trim()
      : '';
    const parsedDeathSolar = parseFlexibleDateInput(!isLiving ? deathSolarInput : '');
    const resolvedDeathYear = !isLiving
      ? parsedDeathSolar.year ??
        (deathYear.trim() && /^\d{4}$/.test(deathYear.trim()) ? Number(deathYear.trim()) : undefined) ??
        parsedDeathLunar.year
      : undefined;
    const resolvedDeathSolarText = !isLiving
      ? parsedDeathSolar.isFullDate
        ? parsedDeathSolar.normalizedDate
        : /^\d{4}$/.test(deathSolarInput.trim())
          ? ''
          : deathSolarInput.trim()
      : '';

    // Auto-flush unsaved quickChildName if the user filled it out without pressing "Đưa vào danh sách con"
    const effectiveQuickChildren = [...queuedQuickChildren];
    if (quickChildOpen && quickChildName.trim().length > 0) {
      if (quickChildName.trim().length < 2) {
        extraErrors.quickChild = 'Họ tên con tạo nhanh phải có ít nhất 2 ký tự.';
      } else {
        const flushedBy = quickChildBirthYear.trim()
          ? Number(quickChildBirthYear.trim())
          : undefined;
        effectiveQuickChildren.push({
          tempId: `QC_FLUSH_${Date.now().toString(36)}`,
          fullName: quickChildName.trim(),
          gender: quickChildGender,
          birthYear: flushedBy && Number.isInteger(flushedBy) ? flushedBy : undefined,
          isLiving: quickChildLiving,
        });
      }
    }

    // Validate quick-created relatives (Father, Mother, Spouse, Children)
    const quickCreatedRelatives: QuickCreatedRelativePayload[] = [];
    let resolvedFatherId = fatherId;
    let resolvedMotherId = motherId;
    let resolvedSpouseId = spouseId;
    const stamp = Date.now().toString(36).slice(-4).toUpperCase();

    if (!resolvedFatherId && quickFatherOpen && quickFatherName.trim().length > 0) {
      if (quickFatherName.trim().length < 2) {
        extraErrors.quickFather = 'Họ tên Cha tạo nhanh phải có ít nhất 2 ký tự.';
      } else {
        const fBy = quickFatherBirthYear.trim() ? Number(quickFatherBirthYear.trim()) : undefined;
        if (
          quickFatherBirthYear.trim() &&
          (!fBy || !Number.isInteger(fBy) || fBy < 1500 || fBy > currentYear)
        ) {
          extraErrors.quickFather = `Năm sinh Cha tạo nhanh phải nằm trong khoảng 1500–${currentYear}.`;
        } else if (fBy && resolvedBirthYear && resolvedBirthYear - fBy < 12) {
          extraErrors.quickFather = `Năm sinh Cha tạo nhanh (${fBy}) phải nhỏ hơn năm sinh con (${resolvedBirthYear}) ít nhất 12 năm.`;
        } else {
          const fGen = Math.max(1, effectiveGen - 1);
          const fId = sanitizeId(`DX0${fGen}F${stamp}`);
          quickCreatedRelatives.push({
            role: 'father',
            member: {
              id: fId,
              fullName: quickFatherName.trim(),
              gender: 'male',
              generation: fGen,
              branch: cleanBranch,
              birthYear: fBy,
              isLiving: quickFatherLiving,
              spouseIds: [],
              version: 1,
              visibility: 'public',
            },
          });
          resolvedFatherId = fId;
        }
      }
    }

    if (!resolvedMotherId && quickMotherOpen && quickMotherName.trim().length > 0) {
      if (quickMotherName.trim().length < 2) {
        extraErrors.quickMother = 'Họ tên Mẹ tạo nhanh phải có ít nhất 2 ký tự.';
      } else {
        const mBy = quickMotherBirthYear.trim() ? Number(quickMotherBirthYear.trim()) : undefined;
        if (
          quickMotherBirthYear.trim() &&
          (!mBy || !Number.isInteger(mBy) || mBy < 1500 || mBy > currentYear)
        ) {
          extraErrors.quickMother = `Năm sinh Mẹ tạo nhanh phải nằm trong khoảng 1500–${currentYear}.`;
        } else if (mBy && resolvedBirthYear && resolvedBirthYear - mBy < 12) {
          extraErrors.quickMother = `Năm sinh Mẹ tạo nhanh (${mBy}) phải nhỏ hơn năm sinh con (${resolvedBirthYear}) ít nhất 12 năm.`;
        } else {
          const mGen = Math.max(1, effectiveGen - 1);
          const mId = sanitizeId(`DX0${mGen}M${stamp}`);
          quickCreatedRelatives.push({
            role: 'mother',
            member: {
              id: mId,
              fullName: quickMotherName.trim(),
              gender: 'female',
              generation: mGen,
              branch: cleanBranch,
              birthYear: mBy,
              isLiving: quickMotherLiving,
              spouseIds: [],
              version: 1,
              visibility: 'public',
            },
          });
          resolvedMotherId = mId;
        }
      }
    }

    if (!resolvedSpouseId && quickSpouseOpen && quickSpouseName.trim().length > 0) {
      if (quickSpouseName.trim().length < 2) {
        extraErrors.quickSpouse = 'Họ tên Vợ/Chồng tạo nhanh phải có ít nhất 2 ký tự.';
      } else {
        const spBy = quickSpouseBirthYear.trim() ? Number(quickSpouseBirthYear.trim()) : undefined;
        if (
          quickSpouseBirthYear.trim() &&
          (!spBy || !Number.isInteger(spBy) || spBy < 1500 || spBy > currentYear)
        ) {
          extraErrors.quickSpouse = `Năm sinh Vợ/Chồng tạo nhanh phải nằm trong khoảng 1500–${currentYear}.`;
        } else {
          const spId = sanitizeId(`DX0${effectiveGen}S${stamp}`);
          const spGender: Gender = gender === 'male' ? 'female' : 'male';
          quickCreatedRelatives.push({
            role: 'spouse',
            member: {
              id: spId,
              fullName: quickSpouseName.trim(),
              gender: spGender,
              generation: effectiveGen,
              branch: cleanBranch,
              birthYear: spBy,
              isLiving: quickSpouseLiving,
              spouseIds: [cleanId],
              version: 1,
              visibility: 'public',
            },
          });
          resolvedSpouseId = spId;
        }
      }
    }

    effectiveQuickChildren.forEach((qc, idx) => {
      if (qc.birthYear !== undefined) {
        if (!Number.isInteger(qc.birthYear) || qc.birthYear < 1500 || qc.birthYear > currentYear) {
          extraErrors[`quickChild_${idx}`] = `Năm sinh của con "${qc.fullName}" phải từ 1500 đến ${currentYear}.`;
          return;
        }
        if (resolvedBirthYear && qc.birthYear - resolvedBirthYear < 12) {
          extraErrors[`quickChild_${idx}`] = `Năm sinh của con "${qc.fullName}" (${qc.birthYear}) phải lớn hơn năm sinh cha/mẹ (${resolvedBirthYear}) ít nhất 12 năm.`;
          return;
        }
      }
      const cGen = Math.min(30, effectiveGen + 1);
      const cId = sanitizeId(`DX0${cGen}C${stamp}${idx + 1}`);
      quickCreatedRelatives.push({
        role: 'child',
        member: {
          id: cId,
          fullName: qc.fullName,
          gender: qc.gender,
          generation: cGen,
          branch: cleanBranch,
          birthOrder: currentLinkedChildren.length + idx + 1,
          birthYear: qc.birthYear,
          isLiving: qc.isLiving,
          fatherId: gender === 'male' ? cleanId : resolvedSpouseId || undefined,
          motherId: gender === 'female' ? cleanId : resolvedSpouseId || undefined,
          fatherRelation: gender === 'male' ? 'ruot' : resolvedSpouseId ? 'ruot' : undefined,
          motherRelation: gender === 'female' ? 'ruot' : resolvedSpouseId ? 'ruot' : undefined,
          spouseIds: [],
          version: 1,
          visibility: 'public',
        },
      });
    });

    // Validate marriage year if spouse is linked
    const parsedMarriageYear =
      resolvedSpouseId && marriageYear.trim() ? Number(marriageYear.trim()) : undefined;
    if (resolvedSpouseId && marriageYear.trim()) {
      const mYearErr = validateMarriageYears(parsedMarriageYear, undefined, currentYear);
      if (mYearErr) {
        extraErrors.marriageYear = mYearErr;
      } else if (parsedMarriageYear) {
        if (resolvedBirthYear && parsedMarriageYear < resolvedBirthYear + 10) {
          extraErrors.marriageYear = `Năm kết hôn (${parsedMarriageYear}) phải lớn hơn năm sinh (${resolvedBirthYear}) ít nhất 10 năm.`;
        } else if (resolvedDeathYear && parsedMarriageYear > resolvedDeathYear) {
          extraErrors.marriageYear = `Năm kết hôn (${parsedMarriageYear}) không thể sau năm mất (${resolvedDeathYear}).`;
        }
      }
    }

    const removedSpouseSet = new Set(
      marriages
        .filter((mr) => pendingRemovedMarriageIds.includes(mr.id))
        .map((mr) => (mr.husbandId === cleanId ? mr.wifeId : mr.husbandId))
    );
    const preservedSpouseIds = (editingMember?.spouseIds ?? []).filter(
      (sid) => !removedSpouseSet.has(sid) && sid !== cleanId
    );
    const nextSpouseIds = resolvedSpouseId
      ? [...new Set([...preservedSpouseIds, resolvedSpouseId])]
      : preservedSpouseIds;

    const normalizedAvatar = photoUrl.trim()
      ? sanitizeImageOrMediaUrl(normalizeMediaLinkInput(photoUrl.trim(), 'image').url)
      : '';
    const normalizedCover = familyCoverUrl.trim()
      ? sanitizeImageOrMediaUrl(normalizeMediaLinkInput(familyCoverUrl.trim(), 'image').url)
      : '';

    const packedOtherName = packOtherNameAndCourtesy(otherName, courtesyName);
    const packedOccupation = packAcademicAndOccupation(academicTitle, occupation);
    const effectiveZalo = zaloSameAsPhone ? phone.trim() : zalo.trim();
    const packedInternalNotes = packZaloAndNotes(effectiveZalo, internalNotes);

    const candidate: Member = {
      id: cleanId,
      fullName: fullName.trim(),
      otherName: packedOtherName || undefined,
      gender,
      generation: effectiveGen,
      generationOverride:
        manualGenOverride && generationOverride ? Number(generationOverride) : undefined,
      surnameOverride: surnameOverride.trim() || undefined,
      branch: cleanBranch,
      birthOrder: birthOrder ? Number(birthOrder) : undefined,
      birthDate: packedBirth.birthDate || undefined,
      birthYear: resolvedBirthYear,
      deathDateSolar: !isLiving ? resolvedDeathSolarText || undefined : undefined,
      deathYear: !isLiving ? resolvedDeathYear : undefined,
      lunarMemorialDate: !isLiving ? normalizedLunarMemorial || undefined : undefined,
      isLunarLeapDeath: !isLiving ? isLunarLeapDeath || parsedDeathLunar.isLeap : false,
      isClanMemorial: !isLiving ? isClanMemorial : false,
      isLiving,
      fatherId: resolvedFatherId || undefined,
      motherId: resolvedMotherId || undefined,
      fatherRelation: resolvedFatherId ? fatherRelation : undefined,
      motherRelation: resolvedMotherId ? motherRelation : undefined,
      spouseIds: nextSpouseIds,
      hometown: hometown.trim() || undefined,
      birthPlace: birthPlace.trim() || undefined,
      province: province.trim() || undefined,
      burialPlace: !isLiving ? burialPlace.trim() || undefined : undefined,
      occupation: packedOccupation || undefined,
      careerHistory: careerHistory.trim() || undefined,
      biography: biography.trim() || undefined,
      photoUrl: normalizedAvatar || undefined,
      familyCoverUrl: normalizedCover || undefined,
      version: (editingMember?.version ?? 0) + 1,
      visibility: editingMember?.visibility ?? 'public',
    };

    const virtualExistingForValidation = [
      ...members,
      ...quickCreatedRelatives.map((q) => q.member),
    ];
    const validation = validateMemberGraphIntegrity(candidate, virtualExistingForValidation, {
      isEdit: Boolean(editingMember),
      spouseIds: nextSpouseIds,
    });
    const piiCandidate: MemberPrivatePii | undefined =
      canEditPii &&
      (phone.trim() || email.trim() || cccd.trim() || detailedAddress.trim() || packedInternalNotes)
        ? {
            memberId: cleanId,
            phone: phone.trim() || undefined,
            email: email.trim() || undefined,
            cccd: cccd.trim() || undefined,
            detailedAddress: detailedAddress.trim() || undefined,
            internalNotes: packedInternalNotes || undefined,
          }
        : undefined;
    const piiValidation = piiCandidate
      ? validatePrivatePiiInput(piiCandidate)
      : { valid: true, errors: {} };

    const mergedErrors: Record<string, string> = {
      ...extraErrors,
      ...validation.errors,
      ...piiValidation.errors,
    };

    if (Object.keys(mergedErrors).length > 0) {
      setFormErrors(mergedErrors);
      // Auto-expand collapsed accordion containing validation error so user never wonders where it is
      setOpenSections((prev) => ({
        ...prev,
        privatePii:
          prev.privatePii ||
          Boolean(piiValidation.errors && Object.keys(piiValidation.errors).length > 0),
        advanced:
          prev.advanced || Boolean(mergedErrors.id || mergedErrors.generation || mergedErrors.branch),
      }));
      scrollFormToTop();
      return;
    }

    const newMarriage: Marriage | undefined = resolvedSpouseId
      ? {
          id: sanitizeId(`HN_${cleanId}_${resolvedSpouseId}`),
          husbandId: gender === 'male' ? cleanId : resolvedSpouseId,
          wifeId: gender === 'female' ? cleanId : resolvedSpouseId,
          status: marriageStatus,
          marriageYear: parsedMarriageYear,
          order: existingMemberMarriages.length + 1,
          visibility: 'public',
        }
      : undefined;

    const familyOps: MemberFormFamilyOps | undefined =
      quickCreatedRelatives.length > 0 ||
      pendingLinkedChildIds.length > 0 ||
      pendingUnlinkedChildIds.length > 0
        ? {
            quickCreatedRelatives:
              quickCreatedRelatives.length > 0 ? quickCreatedRelatives : undefined,
            linkedExistingChildIds:
              pendingLinkedChildIds.length > 0 ? pendingLinkedChildIds : undefined,
            unlinkedChildIds:
              pendingUnlinkedChildIds.length > 0 ? pendingUnlinkedChildIds : undefined,
          }
        : undefined;

    setBusy(true);
    setFormErrors({});
    setVersionConflict(null);
    try {
      await onSaveMember(
        candidate,
        piiCandidate,
        newMarriage,
        pendingRemovedMarriageIds,
        familyOps,
        {
          forceOverwrite,
          suppressConflictToast: true,
        }
      );

      // Save & Close (default UX): close modal immediately, App.tsx focuses the saved member & shows toast
      if (saveMode === 'close') {
        setConfirmDiscard(false);
        onClose();
        return;
      }

      // Save & Add Another (Add mode only): preserve Father/Mother/Branch/Hometown for rapid sibling entry
      const createdNote =
        quickCreatedRelatives.length > 0
          ? ` (kèm ${quickCreatedRelatives.length} người thân tạo nhanh)`
          : '';
      const nextSiblingOrder =
        birthOrder && Number.isFinite(Number(birthOrder))
          ? String(Number(birthOrder) + 1)
          : fatherId || motherId
            ? '2'
            : '';

      onClearRelativeDraft?.();
      piiDirtyRef.current = false;
      setId('');
      setFullName('');
      setOtherName('');
      setCourtesyName('');
      setGenerationOverride('');
      setManualGenOverride(false);
      setManualBirthOrderTouched(Boolean(nextSiblingOrder));
      setSurnameOverride('');
      setBirthOrder(nextSiblingOrder);
      setBirthInput('');
      setBirthLunarInput('');
      setBirthLunarLeap(false);
      setBirthLunarHint(null);
      setBirthDate('');
      setBirthYear('');
      setDeathSolarInput('');
      setDeathDateSolar('');
      setDeathYear('');
      setLunarMemorialDate('');
      setIsLunarLeapDeath(false);
      setIsClanMemorial(false);
      setAutoLunarHint(null);
      setBurialPlace('');
      setBirthPlace('');
      setProvince('');
      setAcademicTitle('');
      setOccupation('');
      setCareerHistory('');
      setBiography('');
      setPhotoUrl('');
      setFamilyCoverUrl('');
      setSpouseId('');
      setPendingRemovedMarriageIds([]);
      setPendingLinkedChildIds([]);
      setPendingUnlinkedChildIds([]);
      setQuickFatherOpen(false);
      setQuickFatherName('');
      setQuickFatherBirthYear('');
      setQuickFatherLiving(true);
      setQuickMotherOpen(false);
      setQuickMotherName('');
      setQuickMotherBirthYear('');
      setQuickMotherLiving(true);
      setQuickSpouseOpen(false);
      setQuickSpouseName('');
      setQuickSpouseBirthYear('');
      setQuickSpouseLiving(true);
      setQuickChildOpen(false);
      setQuickChildName('');
      setQuickChildBirthYear('');
      setQuickChildLiving(true);
      setQueuedQuickChildren([]);
      setMarriageStatus('married');
      setMarriageYear('');
      setPhone('');
      setZalo('');
      setZaloSameAsPhone(false);
      setEmail('');
      setCccd('');
      setDetailedAddress('');
      setInternalNotes('');
      setConfirmDiscard(false);
      setStatusMessage(
        `Đã lưu hồ sơ ${candidate.fullName}${createdNote}. Biểu mẫu đã sẵn sàng để thêm người tiếp theo${
          fatherId || motherId ? ' (giữ nguyên Cha/Mẹ & Chi nhánh)' : ''
        }.`
      );
      scrollFormToTop();
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setVersionConflict({ message: err.message });
      } else {
        const friendly = formatFriendlyCloudError(
          err,
          'Không thể lưu hồ sơ lên Cloud Firestore. Dữ liệu đã được hoàn tác an toàn.'
        );
        setFormErrors({ submit: friendly });
      }
      scrollFormToTop();
    } finally {
      setBusy(false);
    }
  };

  const handleMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeMemberSave('close', false);
  };

  const handleFetchFromAppsScript = async () => {
    if (!appsScriptUrl.trim().startsWith('https://script.google.com/')) {
      setFetchError(
        'Vui lòng nhập đường dẫn Web App công khai dạng https://script.google.com/macros/s/.../exec'
      );
      return;
    }
    setBusy(true);
    setFetchError(null);
    try {
      const res = await fetch(appsScriptUrl.trim());
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      setRawImportText(text);
      setStatusMessage(
        'Đã tải dữ liệu từ Google Apps Script Web App. Vui lòng kiểm tra bản xem trước bên dưới.'
      );
    } catch {
      setFetchError(
        'Không thể gọi trực tiếp URL do chính sách CORS hoặc quyền truy cập. Hãy dùng nút Tải tệp .json từ Google Drive (chạy hàm exportGiaPhaV42ToDrive bên dưới).'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawImportText(String(reader.result ?? ''));
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleExecuteImport = async () => {
    if (!importPreview || importPreview.members.length === 0) return;
    setBusy(true);
    try {
      await onImportBundle(importPreview, importMode);
      const summaryParts = [
        `${importPreview.members.length} thành viên`,
        importPreview.privatePii.length > 0 ? `${importPreview.privatePii.length} bản ghi PII tách riêng` : null,
        importPreview.marriages.length > 0 ? `${importPreview.marriages.length} hôn nhân` : null,
        importPreview.tags.length > 0 ? `${importPreview.tags.length} thẻ` : null,
        importPreview.albums.length > 0 ? `${importPreview.albums.length} album` : null,
        importPreview.media.length > 0 ? `${importPreview.media.length} ảnh/video` : null,
        importPreview.events.length > 0 ? `${importPreview.events.length} sự kiện` : null,
        importPreview.chronicles.length > 0 ? `${importPreview.chronicles.length} mục lịch sử` : null,
      ].filter(Boolean);

      setStatusMessage(
        `Đã nạp thành công gói CSDL v${importPreview.schemaVersion}: ${summaryParts.join(', ')}.`
      );
      setFetchError(null);
      setRawImportText('');
    } catch (err) {
      const msg = formatFriendlyCloudError(
        err,
        'Đồng bộ gói CSDL v4.2 lên Cloud Firestore thất bại.'
      );
      setFetchError(msg);
      setStatusMessage(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_V42_EXPORT_SNIPPET);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2000);
    } catch {
      setCopiedSnippet(false);
    }
  };

  const isStandaloneMemberEditor = initialTab === 'member' || !canManage;
  const activeAdminTab: AdminModalTab = isStandaloneMemberEditor
    ? 'member'
    : tab === 'system' && !isAdmin
      ? 'account'
      : tab;

  const requestCloseModal = () => {
    if (busy) return;
    if (activeAdminTab === 'member' && isMemberFormDirty) {
      setConfirmDiscard(true);
      scrollFormToTop();
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!user) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (photoPickerTarget || locationPickerTarget) return;
      e.preventDefault();
      if (busy) return;
      if (activeAdminTab === 'member' && isMemberFormDirty) {
        setConfirmDiscard(true);
        scrollFormToTop();
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, photoPickerTarget, locationPickerTarget, busy, activeAdminTab, isMemberFormDirty, onClose]);

  // Strict security gate: Guests NEVER render AdminPortalModal; non-managers only see Standalone Member Editor
  if (!user) return null;
  if (!canManage && initialTab !== 'member') return null;

  const handleSaveSystemConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingSystemCfg(true);
    try {
      const days = Math.min(365, Math.max(7, Number(trashDaysDraft) || 30));
      await onSaveSetting({
        key: 'TenDongHo',
        value: clanTitleDraft.trim() || 'Dòng họ Đinh Xuân',
        visibility: 'public',
      });
      await onSaveSetting({
        key: 'KhauHieu',
        value: taglineDraft.trim(),
        visibility: 'public',
      });
      await onSaveSetting({
        key: 'SoNgayLuuThungRac',
        value: String(days),
        visibility: 'public',
      });
      await onSaveSetting({
        key: 'DefaultTreeMode',
        value: defaultTreeModeDraft,
        visibility: 'public',
      });
      setStatusMessage('Đã lưu cấu hình chung hệ thống (TenDongHo, KhauHieu, Thùng rác, Phả đồ mặc định).');
    } finally {
      setSavingSystemCfg(false);
    }
  };

  const adminTabs = [
    { id: 'account' as const, label: 'Phân quyền & Duyệt', icon: ShieldCheck },
    { id: 'tags' as const, label: 'Thẻ & Chi nhánh', icon: TagIcon },
    {
      id: 'trash_audit' as const,
      label: trashCount > 0 ? `Thùng rác & Nhật ký (${trashCount})` : 'Thùng rác & Nhật ký',
      icon: History,
    },
    { id: 'health' as const, label: 'Kiểm tra & Sao lưu', icon: Activity },
    ...(isAdmin ? [{ id: 'system' as const, label: 'Hệ thống', icon: Globe }] : []),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 backdrop-blur-xs p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          requestCloseModal();
        }
      }}
    >
      <div
        className={`w-full ${
          isStandaloneMemberEditor ? 'max-w-3xl' : 'max-w-5xl'
        } max-h-[92vh] flex flex-col rounded-2xl bg-[#F9F7F2] border border-[#E6E1D6] shadow-2xl overflow-hidden`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-white border-b border-[#E6E1D6]">
          <div className="min-w-0">
            <h2
              id="admin-modal-title"
              className="font-serif text-lg sm:text-xl font-semibold text-stone-900 truncate"
            >
              {isStandaloneMemberEditor
                ? editingMember
                  ? `Chỉnh sửa hồ sơ · ${editingMember.fullName}`
                  : 'Thêm thành viên mới'
                : 'Cổng Quản trị & Đồng bộ Dữ liệu'}
            </h2>
            <p className="text-xs text-stone-500 truncate">
              {isStandaloneMemberEditor
                ? canManage
                  ? 'Nhập thông tin cốt lõi, ngày Dương/Âm lịch và liên kết người thân trong phả hệ'
                  : 'Cập nhật hồ sơ thành viên trong phạm vi gia đình 5 đời được phép'
                : isAdmin
                  ? 'Quản trị viên · Toàn quyền phân quyền 4 cấp, biên tập gia phả, sao lưu & cấu hình hệ thống'
                  : 'Quản lý · Biên tập gia phả, duyệt xác thực, quản lý thẻ, thùng rác & kiểm tra dữ liệu'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isStandaloneMemberEditor && canManage && activeAdminTab !== 'member' && (
              <button
                type="button"
                onClick={() => {
                  setTab('member');
                  setStatusMessage(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Thêm thành viên</span>
              </button>
            )}
            <button
              type="button"
              onClick={requestCloseModal}
              aria-label="Đóng cửa sổ"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar (Strictly for Admin Portal mode, never shown in Standalone Member Editor) */}
        {!isStandaloneMemberEditor && canManage && (
          <div className="px-4 sm:px-5 py-2 bg-white border-b border-[#E6E1D6] flex items-center gap-1.5 overflow-x-auto">
            {adminTabs.map((t) => {
              const Icon = t.icon;
              const active = activeAdminTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setStatusMessage(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#EFECE4] text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.label}</span>
                </button>
              );
            })}
            {activeAdminTab === 'member' && (
              <button
                type="button"
                onClick={() => setTab('account')}
                className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer whitespace-nowrap"
              >
                ← Quay lại Quản trị
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div
          ref={modalBodyRef}
          className={`flex-1 overflow-y-auto ${
            isStandaloneMemberEditor ? 'p-3 sm:p-4 space-y-3.5' : 'p-4 sm:p-5 space-y-4'
          }`}
        >
          {confirmDiscard && activeAdminTab === 'member' && (
            <div
              role="alert"
              className="rounded-xl border border-amber-800/30 bg-amber-50 px-3.5 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                <span className="font-medium">
                  Bạn đang có dữ liệu chưa lưu. Bạn có chắc muốn đóng cửa sổ không?
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Tiếp tục nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDiscard(false);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 cursor-pointer"
                >
                  Bỏ thay đổi &amp; Đóng
                </button>
              </div>
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className="rounded-xl border border-emerald-900/25 bg-emerald-50/75 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-950 font-medium flex items-center justify-between gap-2"
            >
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                aria-label="Ẩn thông báo"
                className="text-emerald-900/70 hover:text-emerald-950 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: ACCOUNT, 4-TIER RBAC & APPROVAL QUEUES */}
          {activeAdminTab === 'account' && canManage && (
            <div className="space-y-6">
              <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-serif text-lg font-semibold text-stone-900">
                        {user.displayName || user.email || 'Tài khoản Ban Liên lạc'}
                      </h3>
                      <span
                        data-testid="role-tier-badge"
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          effectiveRoleTier === 'admin'
                            ? 'bg-emerald-50 border-emerald-900/25 text-emerald-950'
                            : 'bg-sky-50 border-sky-900/25 text-sky-950'
                        }`}
                      >
                        {formatRoleTierLabel(effectiveRoleTier)}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600">
                      {effectiveRoleTier === 'admin'
                        ? `Tài khoản Quản trị viên (${user.email}) · Toàn quyền phân quyền 4 cấp, biên tập gia phả, duyệt xác thực, xóa vĩnh viễn, xuất PII & cấu hình hệ thống.`
                        : `Tài khoản Quản lý (${user.email}) · Được chỉnh sửa hồ sơ toàn họ, quản lý sự kiện/tư liệu, thẻ chi nhánh, khôi phục thùng rác và duyệt xác thực thành viên.`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Đăng xuất</span>
                  </button>
                </div>

                {user && onUpdateOwnPhone && (
                  <div className="pt-4 border-t border-[#EFECE4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-stone-800">
                        Số điện thoại liên hệ tài khoản
                      </p>
                      <p className="text-[11px] text-stone-500">
                        Hiển thị trong danh bạ Ban Liên lạc để hỗ trợ xác thực chính chủ &amp; liên hệ nội bộ.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="tel"
                        value={ownPhoneDraft}
                        onChange={(e) => setOwnPhoneDraft(e.target.value)}
                        placeholder="VD: 0912345678"
                        className="w-40 min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-mono text-stone-900"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          const digits = ownPhoneDraft.replace(/[^0-9+]/g, '').trim();
                          if (ownPhoneDraft.trim() && (digits.length < 8 || digits.length > 15)) {
                            setStatusMessage(
                              'Số điện thoại không hợp lệ (cần 8–15 chữ số, ví dụ 0912345678).'
                            );
                            return;
                          }
                          setBusy(true);
                          try {
                            await onUpdateOwnPhone(digits);
                            setStatusMessage('Đã cập nhật số điện thoại tài khoản thành công.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="min-h-[36px] px-3 rounded-lg border border-emerald-900/25 bg-emerald-50 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                      >
                        Lưu SĐT
                      </button>
                    </div>
                  </div>
                )}

                {user && isAdmin && (
                  <div className="pt-4 border-t border-[#EFECE4] flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-stone-600">
                      {cloudSynced
                        ? 'Dữ liệu hiện tại đã đồng bộ với Cloud Firestore (bật Cache offline đa tab).'
                        : 'Đẩy toàn bộ dữ liệu hiện có (Thành viên, Hôn nhân, Thẻ, Album, Ảnh, Sự kiện, Lịch sử) lên Firestore.'}
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onSeedCloud();
                          setStatusMessage(
                            'Đã đồng bộ trọn bộ dữ liệu lên Cloud Firestore thành công.'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                    >
                      <CloudUpload className="w-3.5 h-3.5" />
                      <span>Đồng bộ lên Cloud Firestore</span>
                    </button>
                  </div>
                )}
              </section>

              {/* Self-Service Member Verification Request (for signed-in non-manager/admin users) */}
              {user && !canManage && onSubmitVerificationRequest && (
                <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-stone-900">
                        Xác thực Thành viên chính chủ
                      </h3>
                      <p className="text-xs text-stone-500 mt-0.5">
                        Liên kết tài khoản Google với hồ sơ của bạn trong gia phả để Ban Liên lạc phê duyệt quyền Thành viên xác thực.
                      </p>
                    </div>
                    {myLatestVerification && (
                      <span className="text-xs font-semibold text-amber-900">
                        Trạng thái:{' '}
                        {myLatestVerification.status === 'pending'
                          ? 'Đang chờ Ban Liên lạc duyệt'
                          : myLatestVerification.status === 'approved'
                            ? 'Đã xác thực'
                            : myLatestVerification.status === 'revoked'
                              ? 'Đã thu hồi'
                              : 'Đã từ chối'}
                      </span>
                    )}
                  </div>

                  {!verifiedMemberId && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const target = activeMembers.find((m) => m.id === verifyMemberId);
                        if (!target || !verifyNote.trim()) return;
                        setBusy(true);
                        try {
                          await onSubmitVerificationRequest(target, verifyNote.trim());
                          setVerifyNote('');
                          setStatusMessage(
                            `Đã gửi yêu cầu xác thực hồ sơ "${target.fullName}" tới Ban Liên lạc.`
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-3"
                    >
                      <select
                        aria-label="Chọn hồ sơ của bạn trong gia phả"
                        required
                        value={verifyMemberId}
                        onChange={(e) => setVerifyMemberId(e.target.value)}
                        className="sm:col-span-5 min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                      >
                        <option value="">-- Chọn hồ sơ của bạn --</option>
                        {activeMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            Đời {m.generation} · {m.fullName} ({m.id})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        minLength={5}
                        maxLength={400}
                        value={verifyNote}
                        onChange={(e) => setVerifyNote(e.target.value)}
                        placeholder="Ghi chú xác minh (vd: Con ông Đinh Xuân..., SĐT liên hệ)"
                        className="sm:col-span-5 min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-xs text-stone-900"
                      />
                      <button
                        type="submit"
                        disabled={busy || !verifyMemberId || verifyNote.trim().length < 5}
                        className="sm:col-span-2 min-h-[40px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        Gửi duyệt
                      </button>
                    </form>
                  )}
                </section>
              )}

              {/* Unified Identified Accounts & 4-Tier GAS RBAC Directory (strictly canManage) */}
              {canManage && onSaveRoleBinding && onDeleteRoleBinding && (
                <AdminAccountsPanel
                  isAdmin={isAdmin}
                  canManage={canManage}
                  members={members}
                  privatePiiMap={privatePiiMap}
                  userAccounts={userAccounts}
                  adminRecords={adminRecords}
                  managerRecords={managerRecords}
                  roleBindings={roleBindings}
                  onSaveRoleBinding={onSaveRoleBinding}
                  onDeleteRoleBinding={onDeleteRoleBinding}
                  onToggleAdminGrant={onToggleAdminGrant}
                  onToggleManagerGrant={onToggleManagerGrant}
                  onSyncGasAccounts={onSyncGasAccounts}
                  onStatusMessage={(msg) => setStatusMessage(msg)}
                />
              )}

              {/* Admin & Manager Queue: Approve / Reject / Revoke Member Verifications */}
              {canManage && onReviewVerificationRequest && (
                <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-lg font-semibold text-stone-900">
                      Duyệt xác thực Thành viên chính chủ ({verificationRequests.length})
                    </h3>
                    {pendingVerificationsCount > 0 && (
                      <span className="text-xs font-semibold text-amber-900 tabular-nums">
                        {pendingVerificationsCount} chờ duyệt
                      </span>
                    )}
                  </div>
                  {verificationRequests.length === 0 ? (
                    <p className="text-xs text-stone-500">
                      Chưa có yêu cầu xác thực tài khoản thành viên nào.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE4]">
                      {verificationRequests.map((req) => (
                        <li key={req.id} className="py-3.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-stone-900">
                              {req.userDisplayName}{' '}
                              <span className="text-xs font-normal text-stone-500">
                                ({req.userEmail || req.uid}) → Hồ sơ {req.memberName} ({req.memberId})
                              </span>
                            </p>
                            <span className="text-xs font-medium text-amber-900">
                              {req.status === 'pending'
                                ? 'Chờ duyệt'
                                : req.status === 'approved'
                                  ? 'Đã xác thực'
                                  : req.status === 'revoked'
                                    ? 'Đã thu hồi'
                                    : 'Từ chối'}
                            </span>
                          </div>
                          {req.note && <p className="text-xs text-stone-700">{req.note}</p>}
                          <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
                            {req.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    setBusy(true);
                                    try {
                                      await onReviewVerificationRequest(req, 'approved');
                                      setStatusMessage(
                                        `Đã xác thực tài khoản ${req.userEmail || req.userDisplayName} gắn với hồ sơ ${req.memberName}.`
                                      );
                                    } finally {
                                      setBusy(false);
                                    }
                                  }}
                                  className="px-3 py-1 rounded-md bg-emerald-900 text-white font-medium hover:bg-emerald-800 cursor-pointer"
                                >
                                  Phê duyệt xác thực
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    setBusy(true);
                                    try {
                                      await onReviewVerificationRequest(req, 'rejected');
                                      setStatusMessage(
                                        `Đã từ chối yêu cầu của ${req.userEmail || req.userDisplayName}.`
                                      );
                                    } finally {
                                      setBusy(false);
                                    }
                                  }}
                                  className="px-3 py-1 rounded-md border border-[#D8D1C4] text-stone-700 font-medium cursor-pointer"
                                >
                                  Từ chối
                                </button>
                              </>
                            )}
                            {req.status === 'approved' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await onReviewVerificationRequest(req, 'revoked');
                                    setStatusMessage(
                                      `Đã thu hồi quyền xác thực của ${req.userEmail || req.userDisplayName}.`
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="px-3 py-1 rounded-md border border-rose-200 text-rose-800 font-medium hover:bg-rose-50 cursor-pointer"
                              >
                                Thu hồi xác thực
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Hàng đợi đề xuất chỉnh sửa ({editRequests.length})
                </h3>
                {editRequests.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    Chưa có đề xuất chỉnh sửa nào từ thành viên dòng họ.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#EFECE4]">
                    {editRequests.map((req) => (
                      <li key={req.id} className="py-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-stone-900">
                            {req.memberName}{' '}
                            <span className="font-mono text-xs text-stone-500">
                              ({req.memberId})
                            </span>
                          </p>
                          <span className="text-xs font-medium text-amber-900">
                            {req.status === 'pending'
                              ? 'Chờ duyệt'
                              : req.status === 'approved'
                                ? 'Đã duyệt'
                                : 'Từ chối'}
                          </span>
                        </div>
                        <p className="text-sm text-stone-700">{req.note}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                          <span>Người gửi: {req.requesterName}</span>
                          {canManage && req.status === 'pending' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onReviewEditRequest(req.id, 'approved')}
                                className="px-3 py-1 rounded-md bg-emerald-900 text-white font-medium cursor-pointer"
                              >
                                Duyệt
                              </button>
                              <button
                                type="button"
                                onClick={() => onReviewEditRequest(req.id, 'rejected')}
                                className="px-3 py-1 rounded-md border border-[#D8D1C4] text-stone-700 font-medium cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: SMART GROUPED MEMBER & ISOLATED PII EDITOR */}
          {activeAdminTab === 'member' && (() => {
            const identityExtraCount = [
              courtesyName.trim(),
              academicTitle.trim(),
              careerHistory.trim(),
              biography.trim(),
            ].filter(Boolean).length;
            const geoBurialCount = [
              hometown.trim(),
              birthPlace.trim(),
            ].filter(Boolean).length;
            const mediaPhotoCount = [
              photoUrl.trim(),
              familyCoverUrl.trim(),
            ].filter(Boolean).length;
            const libraryPhotoCount = activeMedia.filter(
              (item) => item.mediaType !== 'video' && item.mediaType !== 'document'
            ).length;
            const privatePiiCount = [
              phone.trim(),
              zaloSameAsPhone ? phone.trim() : zalo.trim(),
              email.trim(),
              cccd.trim(),
              detailedAddress.trim(),
              internalNotes.trim(),
            ].filter(Boolean).length;
            const advancedCount = [
              id.trim(),
              manualGenOverride ? generation.trim() : '',
              manualBranchTouched ? branch.trim() : '',
              surnameOverride.trim(),
            ].filter(Boolean).length;
            const displayGenNum = Number(generationOverride || generation) || 1;
            const displayBranchLabel = branch.trim() || 'Đinh Xuân';
            const editingLineageBadge =
              editingMember && !manualGenOverride && lineageMap[editingMember.id]?.doiLabel
                ? lineageMap[editingMember.id].doiLabel
                : `Đời ${displayGenNum}`;

            const excludeSelf = editingMember ? [editingMember.id] : [];
            const linkedChildIds = currentLinkedChildren.map((c) => c.id);
            const excludeFatherIds = [
              ...excludeSelf,
              ...(motherId ? [motherId] : []),
              ...(spouseId ? [spouseId] : []),
              ...existingPartnerIds,
              ...linkedChildIds,
            ];
            const excludeMotherIds = [
              ...excludeSelf,
              ...(fatherId ? [fatherId] : []),
              ...(spouseId ? [spouseId] : []),
              ...existingPartnerIds,
              ...linkedChildIds,
            ];
            const excludeSpouseIds = [
              ...excludeSelf,
              ...(fatherId ? [fatherId] : []),
              ...(motherId ? [motherId] : []),
              ...existingPartnerIds,
              ...linkedChildIds,
            ];
            const excludeChildPickerIds = [
              ...excludeSelf,
              ...(fatherId ? [fatherId] : []),
              ...(motherId ? [motherId] : []),
              ...(spouseId ? [spouseId] : []),
              ...existingPartnerIds,
              ...linkedChildIds,
            ];

            return (
              <form
                onSubmit={handleMemberSubmit}
                className="bg-white border border-[#E6E1D6] rounded-xl p-3.5 sm:p-5 space-y-4"
              >
                <div ref={formTopRef} />

                {/* Only render inner bar when in Admin Portal sub-tab OR when Manager is editing an existing member (for Delete action) */}
                {(!isStandaloneMemberEditor || (editingMember && canManage)) && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#EFECE4] pb-2.5">
                    {!isStandaloneMemberEditor ? (
                      <div>
                        <h3 className="font-serif text-base font-semibold text-stone-900">
                          {editingMember
                            ? `Chỉnh sửa hồ sơ ${editingMember.fullName}`
                            : 'Thêm thành viên mới'}
                        </h3>
                        <p className="text-xs text-stone-500">
                          Nhập thông tin cốt lõi và liên kết gia đình ở trên; thông tin bổ sung thu gọn bên dưới.
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-stone-500 font-mono">
                        Mã hồ sơ: {editingMember?.id} · v{editingMember?.version ?? 1}
                      </span>
                    )}
                    {editingMember && canManage && (
                      confirmDeleteMember ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteMember(editingMember.id);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-medium hover:bg-amber-800 cursor-pointer"
                          >
                            Chuyển vào Thùng rác ({retentionDays} ngày)
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMember(false)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] text-xs font-medium text-stone-700 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMember(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Chuyển vào Thùng rác</span>
                        </button>
                      )
                    )}
                  </div>
                )}

                {!editingMember && initialRelativeDraft && (
                  <div
                    data-testid="relative-draft-banner"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-900/25 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Link2 className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
                      <span>
                        Đang tạo{' '}
                        <strong>
                          {initialRelativeDraft.role === 'child'
                            ? 'Con mới'
                            : initialRelativeDraft.role === 'father'
                              ? 'Cha mới'
                              : initialRelativeDraft.role === 'mother'
                                ? 'Mẹ mới'
                                : initialRelativeDraft.role === 'spouse'
                                  ? 'Vợ / Chồng mới'
                                  : 'Anh / Chị / Em mới'}
                        </strong>{' '}
                        liên kết tự động với hồ sơ <strong>{initialRelativeDraft.anchorMemberName}</strong>.
                        {initialRelativeDraft.attachAsParentOfId
                          ? ' Sau khi lưu sẽ tự gắn làm Cha/Mẹ.'
                          : ''}
                      </span>
                    </div>
                    {onClearRelativeDraft && (
                      <button
                        type="button"
                        onClick={onClearRelativeDraft}
                        className="text-emerald-900 font-semibold hover:underline cursor-pointer shrink-0"
                      >
                        Hủy liên kết sẵn
                      </button>
                    )}
                  </div>
                )}

                {versionConflict && (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-800/35 bg-amber-50 px-3.5 py-3 text-xs text-amber-950 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                      <p className="leading-relaxed font-medium">{versionConflict.message}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onReloadLatestData && (
                        <button
                          type="button"
                          disabled={reloadingLatest || busy}
                          onClick={async () => {
                            setReloadingLatest(true);
                            try {
                              await onReloadLatestData();
                              setVersionConflict(null);
                              setStatusMessage('Đã tải lại dữ liệu mới nhất từ máy chủ.');
                            } finally {
                              setReloadingLatest(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{reloadingLatest ? 'Đang tải...' : 'Tải bản mới nhất'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => executeMemberSave('close', true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-900/35 bg-white text-amber-950 text-xs font-semibold hover:bg-amber-100/70 disabled:opacity-50 cursor-pointer"
                      >
                        <span>Ghi đè bằng bản đang sửa</span>
                      </button>
                    </div>
                  </div>
                )}

                {Object.keys(formErrors).length > 0 && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 space-y-1"
                  >
                    <p className="font-semibold">
                      Chưa thể lưu hồ sơ — vui lòng kiểm tra lại:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {Object.values(formErrors).map((msg, idx) => (
                        <li key={idx}>{msg}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* TIER 1A: THÔNG TIN CỐT LÕI */}
                <section className="space-y-3 rounded-xl border border-[#E6E1D6] bg-[#FCFBF8] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      1. Thông tin cốt lõi
                    </h4>
                    <span className="text-[11px] text-stone-500">
                      Bắt buộc: Họ tên · Hỗ trợ nhập song song Dương lịch &amp; Âm lịch
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3">
                    <div className="sm:col-span-6 space-y-1">
                      <label htmlFor="m-fullname" className="block text-xs font-medium text-stone-700">
                        Họ và tên *
                      </label>
                      <input
                        id="m-fullname"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="VD: Đinh Xuân Minh"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm text-stone-900"
                      />
                      {formErrors.fullName && (
                        <p className="text-xs text-red-700">{formErrors.fullName}</p>
                      )}
                    </div>

                    <div className="sm:col-span-3 space-y-1">
                      <label htmlFor="m-gender" className="block text-xs font-medium text-stone-700">
                        Giới tính
                      </label>
                      <select
                        id="m-gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value as Gender)}
                        className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D8D1C4] text-sm bg-white text-stone-900"
                      >
                        <option value="male">Nam</option>
                        <option value="female">Nữ</option>
                      </select>
                    </div>

                    <div className="sm:col-span-3 space-y-1">
                      <span className="block text-xs font-medium text-stone-700">Tình trạng</span>
                      <div
                        role="radiogroup"
                        aria-label="Tình trạng còn sống hay đã khuất"
                        className="grid grid-cols-2 rounded-lg border border-[#D8D1C4] bg-white p-0.5 min-h-[40px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setIsLiving(true);
                            setManualLivingTouched(true);
                            setLivingAutoHint(null);
                          }}
                          className={`rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            isLiving
                              ? 'bg-emerald-900 text-white'
                              : 'text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          Còn sống
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsLiving(false);
                            setManualLivingTouched(true);
                            setLivingAutoHint(null);
                          }}
                          className={`rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            !isLiving
                              ? 'bg-amber-900 text-white'
                              : 'text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          Đã khuất
                        </button>
                      </div>
                    </div>

                    {/* Smart Historical Living/Deceased Suggestion Banner */}
                    {livingAutoHint && (
                      <div className="sm:col-span-12 rounded-lg border border-amber-800/25 bg-amber-50/75 px-3 py-2 text-[11px] text-amber-950 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-800 shrink-0" aria-hidden="true" />
                          <span>{livingAutoHint}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setLivingAutoHint(null)}
                          aria-label="Ẩn gợi ý tình trạng"
                          className="text-amber-900/70 hover:text-amber-950 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Real-time Duplicate Warning */}
                    {potentialDuplicates.length > 0 && (
                      <div
                        role="status"
                        className="sm:col-span-12 rounded-lg border border-amber-700/35 bg-amber-50/85 px-3 py-2 text-xs text-amber-950 space-y-1"
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-800 shrink-0" aria-hidden="true" />
                          <span>
                            Phát hiện {potentialDuplicates.length} hồ sơ có thể trùng tên trong gia phả (vẫn có thể lưu nếu là 2 người khác nhau):
                          </span>
                        </div>
                        <ul className="space-y-0.5 pl-5 list-disc text-[11px]">
                          {potentialDuplicates.map(({ member: dup, reason }) => {
                            const dupFather = dup.fatherId ? memberByIdMap.get(dup.fatherId) : undefined;
                            const dupMother = dup.motherId ? memberByIdMap.get(dup.motherId) : undefined;
                            return (
                              <li key={dup.id}>
                                <strong>{dup.fullName}</strong> ({dup.id} · Đời {dup.generation} ·{' '}
                                {dup.branch}
                                {dup.birthYear ? ` · Sinh ${dup.birthYear}` : ''})
                                {dupFather || dupMother
                                  ? ` — Con ${[
                                      dupFather ? `ông ${dupFather.fullName}` : null,
                                      dupMother ? `bà ${dupMother.fullName}` : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' & ')}`
                                  : ''}{' '}
                                <span className="text-amber-800">[{reason}]</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {/* Row 2: Bidirectional Solar + Lunar Birth Date */}
                    <div className="sm:col-span-6 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="m-binput" className="block text-xs font-medium text-stone-700">
                          Ngày / Năm sinh (Dương lịch)
                        </label>
                        {birthYear && (
                          <span className="text-[11px] font-semibold text-emerald-900 tabular-nums">
                            Năm: {birthYear}
                          </span>
                        )}
                      </div>
                      <input
                        id="m-binput"
                        type="text"
                        value={birthInput}
                        onChange={(e) => handleBirthInputChange(e.target.value)}
                        placeholder="DD/MM/YYYY hoặc năm (VD: 1982)"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                      />
                      {(formErrors.birthInput || formErrors.birthYear) && (
                        <p className="text-xs text-red-700">
                          {formErrors.birthInput || formErrors.birthYear}
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-6 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="m-blunar" className="block text-xs font-medium text-stone-700">
                          Ngày sinh (Âm lịch)
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-stone-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={birthLunarLeap}
                            onChange={(e) => {
                              const nextLeap = e.target.checked;
                              setBirthLunarLeap(nextLeap);
                              if (birthLunarInput.trim()) {
                                handleBirthLunarInputChange(birthLunarInput, nextLeap);
                              }
                            }}
                            className="w-3.5 h-3.5 accent-emerald-900"
                          />
                          <span>Nhuận</span>
                        </label>
                      </div>
                      <input
                        id="m-blunar"
                        type="text"
                        value={birthLunarInput}
                        onChange={(e) => handleBirthLunarInputChange(e.target.value)}
                        placeholder="VD: 15/08/1940 ÂL hoặc 15/08 ÂL"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                      />
                      {formErrors.birthLunarInput && (
                        <p className="text-xs text-red-700">{formErrors.birthLunarInput}</p>
                      )}
                      {birthLunarHint && (
                        <p className="text-[11px] font-medium text-emerald-900 inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{birthLunarHint}</span>
                        </p>
                      )}
                    </div>

                    {/* Row 3: Tên khác / Tên húy & Nghề nghiệp */}
                    <div className="sm:col-span-6 space-y-1">
                      <label htmlFor="m-othername" className="block text-xs font-medium text-stone-700">
                        Tên khác / Tên húy
                      </label>
                      <input
                        id="m-othername"
                        type="text"
                        value={otherName}
                        onChange={(e) => setOtherName(e.target.value)}
                        placeholder="VD: Tên gọi ở nhà, tên húy..."
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm text-stone-900"
                      />
                    </div>

                    <div className="sm:col-span-6 space-y-1">
                      <label htmlFor="m-occ" className="block text-xs font-medium text-stone-700">
                        Nghề nghiệp
                      </label>
                      <input
                        id="m-occ"
                        type="text"
                        value={occupation}
                        onChange={(e) => setOccupation(e.target.value)}
                        placeholder="VD: Giáo viên, Bác sĩ, Kinh doanh..."
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm text-stone-900"
                      />
                    </div>

                    {/* Row 4: Thế hệ & Chi nhánh + Con thứ mấy (compact 12-col strip) */}
                    <div className="sm:col-span-9 space-y-1">
                      <span className="block text-xs font-medium text-stone-700">
                        Thế hệ &amp; Chi nhánh
                      </span>
                      <div
                        data-testid="auto-lineage-summary"
                        className={`min-h-[40px] px-3 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
                          manualGenOverride || manualBranchTouched
                            ? 'border-amber-900/30 bg-amber-50/70'
                            : 'border-emerald-900/20 bg-emerald-50/55'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-stone-900">
                            <Sparkles
                              className={`w-3.5 h-3.5 shrink-0 ${
                                manualGenOverride || manualBranchTouched
                                  ? 'text-amber-800'
                                  : 'text-emerald-800'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="tabular-nums">
                              {editingLineageBadge}
                              {manualGenOverride ? ' (Ghi đè)' : ''}
                            </span>
                            <span className="text-stone-400">·</span>
                            <span className="truncate">{displayBranchLabel}</span>
                          </div>
                          <p className="text-[11px] text-stone-600 truncate">
                            {manualGenOverride || manualBranchTouched
                              ? 'Đang dùng chỉnh tay ở mục Tùy chọn nâng cao'
                              : liveAutoInference.hasLinkedSource && liveAutoInference.sourceDescription
                                ? `Tự nhận diện ${liveAutoInference.sourceDescription}`
                                : 'Tự cập nhật khi gắn Cha, Mẹ, Vợ/Chồng hoặc Con'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleOpenAdvancedFromCore}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#D8D1C4] bg-white text-[11px] font-semibold text-stone-700 hover:bg-stone-50 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                          <span>Chỉnh tay</span>
                        </button>
                      </div>
                    </div>

                    <div className="sm:col-span-3 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label htmlFor="m-order" className="block text-xs font-medium text-stone-700">
                          Con thứ mấy
                        </label>
                        {liveAutoInference.suggestedBirthOrder !== undefined &&
                          manualBirthOrderTouched && (
                            <button
                              type="button"
                              onClick={() => {
                                setManualBirthOrderTouched(false);
                                setBirthOrder(String(liveAutoInference.suggestedBirthOrder));
                              }}
                              className="text-[10px] font-semibold text-emerald-900 hover:underline cursor-pointer whitespace-nowrap"
                            >
                              Gợi ý ({liveAutoInference.suggestedBirthOrder})
                            </button>
                          )}
                      </div>
                      <input
                        id="m-order"
                        type="number"
                        min={1}
                        max={30}
                        value={birthOrder}
                        onChange={(e) => {
                          setBirthOrder(e.target.value);
                          setManualBirthOrderTouched(Boolean(e.target.value.trim()));
                        }}
                        placeholder={
                          liveAutoInference.suggestedBirthOrder
                            ? `Gợi ý: ${liveAutoInference.suggestedBirthOrder}`
                            : 'VD: 1, 2...'
                        }
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm tabular-nums"
                      />
                    </div>

                    {/* Row 5: Nơi ở hiện nay / lúc sinh thời */}
                    <div className="sm:col-span-12">
                      <LivingLocationInput
                        id="m-prov"
                        label={
                          !isLiving
                            ? 'Nơi cư trú lúc sinh thời (tùy chọn)'
                            : 'Nơi ở hiện nay (2 cấp chuẩn 2025)'
                        }
                        value={province}
                        onChange={setProvince}
                        onOpenMapPicker={() => setLocationPickerTarget('living')}
                      />
                    </div>
                  </div>

                  {/* Smart Deceased Block: Bidirectional Solar/Lunar Death Date + Burial Location & GPS */}
                  {!isLiving && (
                    <div className="pt-3 mt-1 border-t border-[#EAE4D7] grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3">
                      <div className="sm:col-span-6 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="m-dsolar" className="block text-xs font-medium text-stone-700">
                            Ngày / Năm mất (Dương lịch)
                          </label>
                          {deathYear && (
                            <span className="text-[11px] font-semibold text-amber-900 tabular-nums">
                              Năm mất: {deathYear}
                            </span>
                          )}
                        </div>
                        <input
                          id="m-dsolar"
                          type="text"
                          value={deathSolarInput}
                          onChange={(e) => handleDeathSolarInputChange(e.target.value)}
                          placeholder="DD/MM/YYYY (tự đổi ÂL) hoặc năm"
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                        />
                        {(formErrors.deathSolarInput || formErrors.deathYear) && (
                          <p className="text-xs text-red-700">
                            {formErrors.deathSolarInput || formErrors.deathYear}
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-6 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="m-lunar" className="block text-xs font-medium text-stone-700">
                            Ngày mất / Giỗ (Âm lịch)
                          </label>
                          <label className="inline-flex items-center gap-1 text-[11px] text-stone-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isLunarLeapDeath}
                              onChange={(e) => {
                                const nextLeap = e.target.checked;
                                setIsLunarLeapDeath(nextLeap);
                                if (lunarMemorialDate.trim()) {
                                  handleDeathLunarInputChange(lunarMemorialDate, nextLeap);
                                }
                              }}
                              className="w-3.5 h-3.5 accent-emerald-900"
                            />
                            <span>Nhuận</span>
                          </label>
                        </div>
                        <input
                          id="m-lunar"
                          type="text"
                          value={lunarMemorialDate}
                          onChange={(e) => handleDeathLunarInputChange(e.target.value)}
                          placeholder="VD: 20/07 ÂL hoặc 20/07/1990 ÂL"
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                        />
                        {formErrors.lunarMemorialDate && (
                          <p className="text-xs text-red-700">{formErrors.lunarMemorialDate}</p>
                        )}
                        {autoLunarHint && (
                          <p className="text-[11px] font-medium text-emerald-900 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{autoLunarHint}</span>
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-12 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor="m-burial" className="block text-xs font-medium text-stone-700">
                            Nơi an táng / Mộ phần (hỗ trợ link Google Maps hoặc tọa độ GPS)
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
                          id="m-burial"
                          type="text"
                          list="burialLocationsList"
                          value={burialPlace}
                          onChange={(e) => setBurialPlace(e.target.value)}
                          placeholder="VD: Nghĩa trang xã Xuân Hòa — https://maps.app.goo.gl/..."
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                        />
                        <datalist id="burialLocationsList">
                          {burialPlaceSuggestions.map((place) => (
                            <option key={place} value={place} />
                          ))}
                        </datalist>
                      </div>

                      <div className="sm:col-span-12 flex flex-wrap items-center gap-5 pt-0.5">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isClanMemorial}
                            onChange={(e) => setIsClanMemorial(e.target.checked)}
                            className="w-4 h-4 accent-emerald-900"
                          />
                          <span>Đưa vào Lịch Giỗ chung dòng họ</span>
                        </label>
                      </div>
                    </div>
                  )}
                </section>

                {/* TIER 1B: LIÊN KẾT GIA ĐÌNH THÔNG MINH (CHA, MẸ, VỢ/CHỒNG, CON) */}
                <section className="space-y-4 rounded-xl border border-[#E6E1D6] bg-[#FCFBF8] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                        2. Liên kết gia đình thông minh
                      </h4>
                    </div>
                    <span className="text-[11px] text-stone-500">
                      Gõ tên để tìm nhanh hoặc tạo người thân ngay tại chỗ
                    </span>
                  </div>

                  {autoSuggestNotice && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-900/20 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950">
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
                        <span>{autoSuggestNotice}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAutoSuggestNotice(null)}
                        className="text-emerald-900/70 hover:text-emerald-950 cursor-pointer"
                        aria-label="Ẩn thông báo gợi ý"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Father & Mother Row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {/* Father */}
                    <div className="space-y-2 rounded-lg border border-[#EAE4D7] bg-white p-3">
                      <div className="flex items-end gap-2">
                        <div className="flex-1 min-w-0">
                          <SearchableMemberPicker
                            id="m-father-search"
                            label="Cha"
                            placeholder="Chọn hoặc tìm Cha theo tên, năm sinh..."
                            members={activeMembers}
                            marriages={marriages}
                            selectedId={fatherId}
                            onSelect={handleSelectFather}
                            gender="male"
                            excludeIds={excludeFatherIds}
                            relationContext={{
                              ...baseDraftRelationContext,
                              role: 'father',
                            }}
                            quickCreateLabel="Tạo nhanh Cha"
                            quickCreateActive={quickFatherOpen}
                            onQuickCreateClick={() => {
                              handleSelectFather('');
                              setQuickFatherOpen((prev) => !prev);
                            }}
                          />
                        </div>
                        <div className="w-24 shrink-0 space-y-1">
                          <label htmlFor="m-frel" className="block text-[11px] font-medium text-stone-600">
                            Quan hệ
                          </label>
                          <select
                            id="m-frel"
                            value={fatherRelation}
                            onChange={(e) => setFatherRelation(e.target.value as ParentRelationType)}
                            className="w-full min-h-[40px] px-2 rounded-lg border border-[#D8D1C4] text-xs bg-white"
                          >
                            <option value="ruot">Ruột</option>
                            <option value="nuoi">Nuôi</option>
                            <option value="ke">Kế</option>
                            <option value="rieng">Con riêng</option>
                          </select>
                        </div>
                      </div>
                      {quickFatherOpen && !fatherId && (
                        <div className="rounded-lg border border-emerald-900/20 bg-emerald-50/40 p-2.5 space-y-2">
                          <p className="text-[11px] font-semibold text-emerald-950">
                            Tạo nhanh hồ sơ Cha (Đời {Math.max(1, (Number(generation) || 2) - 1)}):
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={quickFatherName}
                              onChange={(e) => setQuickFatherName(e.target.value)}
                              placeholder="Họ tên Cha *"
                              className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                            <input
                              type="number"
                              value={quickFatherBirthYear}
                              onChange={(e) => setQuickFatherBirthYear(e.target.value)}
                              placeholder="Năm sinh"
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={quickFatherLiving}
                              onChange={(e) => setQuickFatherLiving(e.target.checked)}
                              className="w-3.5 h-3.5 accent-emerald-900"
                            />
                            <span>Còn sống</span>
                          </label>
                        </div>
                      )}
                    </div>

                    {/* Mother */}
                    <div className="space-y-2 rounded-lg border border-[#EAE4D7] bg-white p-3">
                      <div className="flex items-end gap-2">
                        <div className="flex-1 min-w-0">
                          <SearchableMemberPicker
                            id="m-mother-search"
                            label="Mẹ"
                            placeholder="Chọn hoặc tìm Mẹ theo tên, năm sinh..."
                            members={activeMembers}
                            marriages={marriages}
                            selectedId={motherId}
                            onSelect={handleSelectMother}
                            gender="female"
                            excludeIds={excludeMotherIds}
                            relationContext={{
                              ...baseDraftRelationContext,
                              role: 'mother',
                            }}
                            quickCreateLabel="Tạo nhanh Mẹ"
                            quickCreateActive={quickMotherOpen}
                            onQuickCreateClick={() => {
                              handleSelectMother('');
                              setQuickMotherOpen((prev) => !prev);
                            }}
                          />
                        </div>
                        <div className="w-24 shrink-0 space-y-1">
                          <label htmlFor="m-mrel" className="block text-[11px] font-medium text-stone-600">
                            Quan hệ
                          </label>
                          <select
                            id="m-mrel"
                            value={motherRelation}
                            onChange={(e) => setMotherRelation(e.target.value as ParentRelationType)}
                            className="w-full min-h-[40px] px-2 rounded-lg border border-[#D8D1C4] text-xs bg-white"
                          >
                            <option value="ruot">Ruột</option>
                            <option value="nuoi">Nuôi</option>
                            <option value="ke">Kế</option>
                            <option value="rieng">Con riêng</option>
                          </select>
                        </div>
                      </div>
                      {quickMotherOpen && !motherId && (
                        <div className="rounded-lg border border-emerald-900/20 bg-emerald-50/40 p-2.5 space-y-2">
                          <p className="text-[11px] font-semibold text-emerald-950">
                            Tạo nhanh hồ sơ Mẹ (Đời {Math.max(1, (Number(generation) || 2) - 1)}):
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={quickMotherName}
                              onChange={(e) => setQuickMotherName(e.target.value)}
                              placeholder="Họ tên Mẹ *"
                              className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                            <input
                              type="number"
                              value={quickMotherBirthYear}
                              onChange={(e) => setQuickMotherBirthYear(e.target.value)}
                              placeholder="Năm sinh"
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={quickMotherLiving}
                              onChange={(e) => setQuickMotherLiving(e.target.checked)}
                              className="w-3.5 h-3.5 accent-emerald-900"
                            />
                            <span>Còn sống</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Spouse & Children Row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {/* Spouse */}
                    <div className="space-y-2.5 rounded-lg border border-[#EAE4D7] bg-white p-3">
                      <SearchableMemberPicker
                        id="m-spouse-search"
                        label={editingMember ? 'Thêm Vợ / Chồng' : 'Vợ / Chồng'}
                        placeholder="Chọn hoặc tìm Vợ/Chồng theo tên, năm sinh..."
                        members={activeMembers}
                        marriages={marriages}
                        selectedId={spouseId}
                        onSelect={handleSelectSpouse}
                        excludeIds={excludeSpouseIds}
                        relationContext={{
                          ...baseDraftRelationContext,
                          role: 'spouse',
                        }}
                        quickCreateLabel="Tạo nhanh Vợ/Chồng"
                        quickCreateActive={quickSpouseOpen}
                        onQuickCreateClick={() => {
                          handleSelectSpouse('');
                          setQuickSpouseOpen((prev) => !prev);
                        }}
                      />

                      {quickSpouseOpen && !spouseId && (
                        <div className="rounded-lg border border-emerald-900/20 bg-emerald-50/40 p-2.5 space-y-2">
                          <p className="text-[11px] font-semibold text-emerald-950">
                            Tạo nhanh {gender === 'male' ? 'Vợ (Nữ)' : 'Chồng (Nam)'}:
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={quickSpouseName}
                              onChange={(e) => setQuickSpouseName(e.target.value)}
                              placeholder="Họ tên Vợ/Chồng *"
                              className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                            <input
                              type="number"
                              value={quickSpouseBirthYear}
                              onChange={(e) => setQuickSpouseBirthYear(e.target.value)}
                              placeholder="Năm sinh"
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={quickSpouseLiving}
                              onChange={(e) => setQuickSpouseLiving(e.target.checked)}
                              className="w-3.5 h-3.5 accent-emerald-900"
                            />
                            <span>Còn sống</span>
                          </label>
                        </div>
                      )}

                      {(spouseId || (quickSpouseOpen && quickSpouseName.trim())) && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div className="space-y-1">
                            <label htmlFor="m-mstatus" className="block text-[11px] font-medium text-stone-600">
                              Tình trạng hôn nhân
                            </label>
                            <select
                              id="m-mstatus"
                              value={marriageStatus}
                              onChange={(e) => setMarriageStatus(e.target.value as MarriageStatus)}
                              className="w-full min-h-[36px] px-2 rounded-lg border border-[#D8D1C4] text-xs bg-white"
                            >
                              <option value="married">Đang kết hôn</option>
                              <option value="first_wife">Vợ cả</option>
                              <option value="concubine">Vợ thứ / Kế thất</option>
                              <option value="remarried">Tái hôn</option>
                              <option value="widowed">Góa</option>
                              <option value="divorced">Đã ly hôn</option>
                              <option value="separated">Ly thân</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label htmlFor="m-myear" className="block text-[11px] font-medium text-stone-600">
                              Năm kết hôn
                            </label>
                            <input
                              id="m-myear"
                              type="number"
                              value={marriageYear}
                              onChange={(e) => setMarriageYear(e.target.value)}
                              placeholder="VD: 1995"
                              className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] text-xs"
                            />
                          </div>
                        </div>
                      )}

                      {formErrors.spouseIds && (
                        <p className="text-xs text-red-700">{formErrors.spouseIds}</p>
                      )}

                      {editingMember && existingMemberMarriages.length > 0 && (
                        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] p-2.5 space-y-1.5">
                          <p className="text-[11px] font-semibold text-stone-600">
                            Đang liên kết ({existingMemberMarriages.length}):
                          </p>
                          <ul className="space-y-1">
                            {existingMemberMarriages.map((mr) => {
                              const partnerId =
                                mr.husbandId === editingMember.id ? mr.wifeId : mr.husbandId;
                              const partner = activeMembers.find((m) => m.id === partnerId);
                              return (
                                <li
                                  key={mr.id}
                                  className="flex items-center justify-between gap-2 text-xs bg-white border border-[#EFECE4] rounded-md px-2.5 py-1"
                                >
                                  <span className="text-stone-800 truncate">
                                    <strong>{partner?.fullName ?? partnerId}</strong> ·{' '}
                                    {formatMarriageStatusLabel(mr.status)}
                                    {mr.marriageYear ? ` (${mr.marriageYear})` : ''}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingRemovedMarriageIds((prev) => [...prev, mr.id])
                                    }
                                    className="text-rose-700 hover:underline text-[11px] font-medium shrink-0 cursor-pointer"
                                  >
                                    Gỡ
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                      {editingMember && pendingRemovedMarriageIds.length > 0 && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-700/25 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-950">
                          <span>
                            Đã đánh dấu gỡ {pendingRemovedMarriageIds.length} liên kết hôn phối (chỉ áp dụng khi bấm Lưu).
                          </span>
                          <button
                            type="button"
                            onClick={() => setPendingRemovedMarriageIds([])}
                            className="font-semibold text-emerald-900 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Hoàn tác
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Children (Existing + Inline Quick Add) */}
                    <div className="space-y-2.5 rounded-lg border border-[#EAE4D7] bg-white p-3">
                      <SearchableMemberPicker
                        id="m-child-search"
                        label={`Con cái (${currentLinkedChildren.length + queuedQuickChildren.length})`}
                        placeholder="Chọn con chưa gắn Cha/Mẹ hoặc gõ tên..."
                        members={activeMembers}
                        marriages={marriages}
                        selectedId=""
                        onSelect={handleLinkExistingChild}
                        excludeIds={excludeChildPickerIds}
                        relationContext={{
                          ...baseDraftRelationContext,
                          role: 'child',
                        }}
                        quickCreateLabel="Tạo nhanh Con"
                        quickCreateActive={quickChildOpen}
                        onQuickCreateClick={() => setQuickChildOpen((prev) => !prev)}
                      />

                      {quickChildOpen && (
                        <div className="rounded-lg border border-emerald-900/20 bg-emerald-50/40 p-2.5 space-y-2">
                          <p className="text-[11px] font-semibold text-emerald-950">
                            Thêm nhanh con mới (Đời {Math.min(30, (Number(generation) || 1) + 1)}):
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={quickChildName}
                              onChange={(e) => setQuickChildName(e.target.value)}
                              placeholder="Họ và tên con *"
                              className="sm:col-span-6 min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                            <select
                              value={quickChildGender}
                              onChange={(e) => setQuickChildGender(e.target.value as Gender)}
                              aria-label="Giới tính con mới"
                              className="sm:col-span-3 min-h-[36px] px-2 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            >
                              <option value="male">Nam</option>
                              <option value="female">Nữ</option>
                            </select>
                            <input
                              type="number"
                              value={quickChildBirthYear}
                              onChange={(e) => setQuickChildBirthYear(e.target.value)}
                              placeholder="Năm sinh"
                              className="sm:col-span-3 min-h-[36px] px-2 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={quickChildLiving}
                                onChange={(e) => setQuickChildLiving(e.target.checked)}
                                className="w-3.5 h-3.5 accent-emerald-900"
                              />
                              <span>Còn sống</span>
                            </label>
                            <button
                              type="button"
                              disabled={quickChildName.trim().length < 2}
                              onClick={handleAddQuickChildToQueue}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 text-white text-[11px] font-semibold hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Đưa vào danh sách con</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {(currentLinkedChildren.length > 0 || queuedQuickChildren.length > 0) && (
                        <ul className="space-y-1 max-h-36 overflow-y-auto">
                          {currentLinkedChildren.map((child) => {
                            const slotField: 'fatherId' | 'motherId' =
                              gender === 'female' ? 'motherId' : 'fatherId';
                            const prevSlotId = child[slotField];
                            const replacingOther =
                              Boolean(prevSlotId) && prevSlotId !== editingMember?.id;
                            const prevSlotParent = replacingOther
                              ? activeMembers.find((m) => m.id === prevSlotId)
                              : undefined;
                            return (
                              <li
                                key={child.id}
                                className="flex items-center justify-between gap-2 text-xs bg-[#FAF8F4] border border-[#EFECE4] rounded-md px-2.5 py-1.5"
                              >
                                <div className="min-w-0">
                                  <span className="text-stone-800 block truncate">
                                    <strong>{child.fullName}</strong> ·{' '}
                                    {child.gender === 'male' ? 'Nam' : 'Nữ'}
                                    {child.birthYear ? ` (${child.birthYear})` : ''}
                                  </span>
                                  {replacingOther && (
                                    <span className="text-[10.5px] text-amber-800 block truncate">
                                      Lưu ý: sẽ thay {gender === 'female' ? 'Mẹ' : 'Cha'} cũ (
                                      {prevSlotParent?.fullName ?? prevSlotId})
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleUnlinkExistingChild(child.id)}
                                  className="text-rose-700 hover:underline text-[11px] font-medium shrink-0 cursor-pointer"
                                >
                                  Gỡ
                                </button>
                              </li>
                            );
                          })}
                          {editingMember && pendingUnlinkedChildIds.length > 0 && (
                            <li className="flex items-center justify-between gap-2 rounded-md border border-amber-700/25 bg-amber-50/70 px-2.5 py-1 text-[11px] text-amber-950">
                              <span>
                                Đã đánh dấu gỡ {pendingUnlinkedChildIds.length} con (áp dụng khi Lưu).
                              </span>
                              <button
                                type="button"
                                onClick={() => setPendingUnlinkedChildIds([])}
                                className="font-semibold text-emerald-900 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Hoàn tác
                              </button>
                            </li>
                          )}
                          {queuedQuickChildren.map((qc) => (
                            <li
                              key={qc.tempId}
                              className="flex items-center justify-between gap-2 text-xs bg-emerald-50/70 border border-emerald-900/20 rounded-md px-2.5 py-1"
                            >
                              <span className="text-emerald-950 truncate">
                                <strong>{qc.fullName}</strong> · {qc.gender === 'male' ? 'Nam' : 'Nữ'}
                                {qc.birthYear ? ` (${qc.birthYear})` : ''} ·{' '}
                                <span className="italic">tạo mới khi lưu</span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setQueuedQuickChildren((prev) =>
                                    prev.filter((x) => x.tempId !== qc.tempId)
                                  )
                                }
                                className="text-rose-700 hover:underline text-[11px] font-medium shrink-0 cursor-pointer"
                              >
                                Xóa
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </section>

                {/* TIER 2: CÁC MỤC MỞ RỘNG THU GỌN */}
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 px-1">
                    Thông tin bổ sung (nhấn để mở rộng)
                  </p>

                  {/* Accordion A: Tên tự / Pháp danh, Học vị, Công tác & Tiểu sử */}
                  <div className="rounded-xl border border-[#E6E1D6] overflow-hidden bg-white">
                    <button
                      type="button"
                      onClick={() => toggleSection('identityExtra')}
                      aria-expanded={openSections.identityExtra}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {openSections.identityExtra ? (
                          <ChevronDown className="w-4 h-4 text-emerald-900 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-stone-900 truncate">
                          Tên tự / Pháp danh, Học vị, Công tác &amp; Tiểu sử
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-stone-500 shrink-0">
                        {identityExtraCount > 0 ? `${identityExtraCount} mục đã nhập` : 'Tùy chọn'}
                      </span>
                    </button>
                    {openSections.identityExtra && (
                      <div className="p-4 pt-2.5 border-t border-[#EFECE4] grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-7 space-y-1">
                          <label htmlFor="m-courtesy" className="block text-xs font-medium text-stone-700">
                            Tên tự / Pháp danh / Thụy hiệu
                          </label>
                          <input
                            id="m-courtesy"
                            type="text"
                            value={courtesyName}
                            onChange={(e) => setCourtesyName(e.target.value)}
                            placeholder="VD: Tự Phúc Minh / Pháp danh Thiện Tâm"
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                          />
                        </div>
                        <div className="sm:col-span-5 space-y-1">
                          <label htmlFor="m-academic" className="block text-xs font-medium text-stone-700">
                            Học vị / Chức danh
                          </label>
                          <input
                            id="m-academic"
                            type="text"
                            value={academicTitle}
                            onChange={(e) => setAcademicTitle(e.target.value)}
                            placeholder="VD: Tiến sĩ, Thạc sĩ, Bác sĩ, Kỹ sư..."
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                          />
                        </div>
                        <div className="sm:col-span-12 space-y-1">
                          <label htmlFor="m-career" className="block text-xs font-medium text-stone-700">
                            Quá trình công tác &amp; Khen thưởng
                          </label>
                          <textarea
                            id="m-career"
                            rows={2}
                            value={careerHistory}
                            onChange={(e) => setCareerHistory(e.target.value)}
                            className="w-full p-2.5 rounded-lg border border-[#D8D1C4] text-sm"
                          />
                        </div>
                        <div className="sm:col-span-12 space-y-1">
                          <label htmlFor="m-bio" className="block text-xs font-medium text-stone-700">
                            Tiểu sử &amp; Ghi chú công khai
                          </label>
                          <textarea
                            id="m-bio"
                            rows={3}
                            value={biography}
                            onChange={(e) => setBiography(e.target.value)}
                            placeholder="Tóm tắt tiểu sử, kỷ niệm, dấu ấn cuộc đời..."
                            className="w-full p-2.5 rounded-lg border border-[#D8D1C4] text-sm"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion B: Quê quán gốc & Nơi sinh */}
                  <div className="rounded-xl border border-[#E6E1D6] overflow-hidden bg-white">
                    <button
                      type="button"
                      onClick={() => toggleSection('geoBurial')}
                      aria-expanded={openSections.geoBurial}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {openSections.geoBurial ? (
                          <ChevronDown className="w-4 h-4 text-emerald-900 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-stone-900 truncate">
                          Quê quán gốc &amp; Nơi sinh
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-stone-500 shrink-0">
                        {geoBurialCount > 0 ? `${geoBurialCount} mục đã nhập` : 'Tùy chọn'}
                      </span>
                    </button>
                    {openSections.geoBurial && (
                      <div className="p-4 pt-2.5 border-t border-[#EFECE4] grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label htmlFor="m-hometown" className="block text-xs font-medium text-stone-700">
                            Quê quán gốc
                          </label>
                          <input
                            id="m-hometown"
                            type="text"
                            value={hometown}
                            onChange={(e) => setHometown(e.target.value)}
                            placeholder="VD: Xã Xuân Hòa, Nam Đàn"
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="m-bplace" className="block text-xs font-medium text-stone-700">
                            Nơi sinh
                          </label>
                          <input
                            id="m-bplace"
                            type="text"
                            value={birthPlace}
                            onChange={(e) => setBirthPlace(e.target.value)}
                            placeholder="VD: Nghệ An"
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion C: Ảnh chân dung & Ảnh bìa (Tải ảnh / Chọn trong kho) */}
                  <div className="rounded-xl border border-[#E6E1D6] overflow-hidden bg-white">
                    <button
                      type="button"
                      onClick={() => toggleSection('mediaBio')}
                      aria-expanded={openSections.mediaBio}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {openSections.mediaBio ? (
                          <ChevronDown className="w-4 h-4 text-emerald-900 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-stone-900 truncate">
                          Ảnh chân dung &amp; Ảnh bìa (Tải ảnh / Chọn trong kho)
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-stone-500 shrink-0">
                        {mediaPhotoCount > 0 ? `${mediaPhotoCount}/2 ảnh đã chọn` : 'Tùy chọn'}
                      </span>
                    </button>
                    {openSections.mediaBio && (
                      <div className="p-4 pt-3 border-t border-[#EFECE4] space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          <div className="space-y-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="block text-xs font-semibold text-stone-800">
                                Ảnh đại diện
                              </span>
                              {photoUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPhotoUrl('')}
                                  className="text-[11px] font-medium text-rose-700 hover:underline cursor-pointer"
                                >
                                  Gỡ ảnh
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              {photoUrl ? (
                                <img
                                  src={sanitizeImageOrMediaUrl(
                                    normalizeMediaLinkInput(photoUrl, 'image').url
                                  )}
                                  alt="Xem trước ảnh đại diện"
                                  className="w-14 h-14 rounded-full object-cover border border-[#D8D1C4] shrink-0"
                                />
                              ) : (
                                <div className="w-14 h-14 rounded-full border border-dashed border-[#D8D1C4] bg-white flex items-center justify-center text-stone-400 shrink-0">
                                  <Camera className="w-5 h-5" aria-hidden="true" />
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openPhotoPicker('avatar', 'upload')}
                                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                                >
                                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Tải ảnh từ máy</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openPhotoPicker('avatar', 'library')}
                                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-emerald-900/25 bg-white text-xs font-medium text-emerald-950 hover:bg-emerald-50 cursor-pointer"
                                >
                                  <ImageIcon className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                                  <span>
                                    Chọn trong kho{libraryPhotoCount > 0 ? ` (${libraryPhotoCount})` : ''}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="block text-xs font-semibold text-stone-800">
                                Ảnh bìa tường hồ sơ
                              </span>
                              {familyCoverUrl && (
                                <button
                                  type="button"
                                  onClick={() => setFamilyCoverUrl('')}
                                  className="text-[11px] font-medium text-rose-700 hover:underline cursor-pointer"
                                >
                                  Gỡ bìa
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              {familyCoverUrl ? (
                                <img
                                  src={sanitizeImageOrMediaUrl(
                                    normalizeMediaLinkInput(familyCoverUrl, 'image').url
                                  )}
                                  alt="Xem trước ảnh bìa"
                                  className="w-20 h-14 rounded-lg object-cover border border-[#D8D1C4] shrink-0"
                                />
                              ) : (
                                <div className="w-20 h-14 rounded-lg border border-dashed border-[#D8D1C4] bg-white flex items-center justify-center text-stone-400 shrink-0">
                                  <ImageIcon className="w-5 h-5" aria-hidden="true" />
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openPhotoPicker('cover', 'upload')}
                                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                                >
                                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Tải ảnh từ máy</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openPhotoPicker('cover', 'library')}
                                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-emerald-900/25 bg-white text-xs font-medium text-emerald-950 hover:bg-emerald-50 cursor-pointer"
                                >
                                  <ImageIcon className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                                  <span>
                                    Chọn trong kho{libraryPhotoCount > 0 ? ` (${libraryPhotoCount})` : ''}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion D: Liên hệ Bảo mật (Nội bộ PII — tách riêng khỏi công khai) */}
                  <div className="rounded-xl border border-amber-900/25 overflow-hidden bg-[#FAF8F4]">
                    <button
                      type="button"
                      onClick={() => toggleSection('privatePii')}
                      aria-expanded={openSections.privatePii}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F3EDE0] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {openSections.privatePii ? (
                          <ChevronDown className="w-4 h-4 text-amber-900 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-amber-900/70 shrink-0" />
                        )}
                        <Lock className="w-3.5 h-3.5 text-amber-900 shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold text-amber-950 truncate">
                          Liên hệ bảo mật (SĐT, Zalo, Email, CCCD, Địa chỉ nội bộ)
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-amber-900/80 shrink-0">
                        {!canEditPii
                          ? 'Chỉ Quản lý'
                          : privatePiiCount > 0
                            ? `${privatePiiCount} mục bảo mật`
                            : 'Riêng tư'}
                      </span>
                    </button>
                    {openSections.privatePii && (
                      <div className="p-4 pt-2.5 border-t border-amber-900/15 space-y-3">
                        {!canEditPii ? (
                          <p className="text-xs text-amber-950 leading-relaxed">
                            Thông tin liên hệ bảo mật (SĐT, Email, CCCD, địa chỉ chi tiết) của hồ sơ người thân khác chỉ Quản lý / Ban Liên lạc hoặc chính chủ hồ sơ mới được phép cập nhật để đảm bảo riêng tư.
                          </p>
                        ) : (
                          <>
                            <p className="text-[11px] text-amber-900/80">
                              Lưu tách riêng trong kho bảo mật — không hiển thị công khai cho khách.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label htmlFor="m-phone" className="block text-xs font-medium text-stone-700">
                                  Số điện thoại
                                </label>
                                <input
                                  id="m-phone"
                                  type="tel"
                                  value={phone}
                                  onChange={(e) => {
                                    piiDirtyRef.current = true;
                                    setPhone(e.target.value);
                                    if (zaloSameAsPhone) setZalo(e.target.value);
                                  }}
                                  placeholder="VD: 0912345678"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs font-mono"
                                />
                              </div>

                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <label htmlFor="m-zalo" className="block text-xs font-medium text-stone-700">
                                    Số Zalo
                                  </label>
                                  <label className="inline-flex items-center gap-1 text-[11px] text-emerald-900 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={zaloSameAsPhone}
                                      onChange={(e) => {
                                        piiDirtyRef.current = true;
                                        setZaloSameAsPhone(e.target.checked);
                                        if (e.target.checked) setZalo(phone);
                                      }}
                                      className="w-3.5 h-3.5 accent-emerald-900"
                                    />
                                    <span>Dùng chung SĐT</span>
                                  </label>
                                </div>
                                <input
                                  id="m-zalo"
                                  type="tel"
                                  value={zaloSameAsPhone ? phone : zalo}
                                  disabled={zaloSameAsPhone}
                                  onChange={(e) => {
                                    piiDirtyRef.current = true;
                                    setZalo(e.target.value);
                                  }}
                                  placeholder="Số Zalo liên lạc"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs font-mono disabled:bg-stone-100"
                                />
                              </div>

                              <div className="space-y-1">
                                <label htmlFor="m-email" className="block text-xs font-medium text-stone-700">
                                  Gmail / Email
                                </label>
                                <input
                                  id="m-email"
                                  type="email"
                                  value={email}
                                  onChange={(e) => {
                                    piiDirtyRef.current = true;
                                    setEmail(e.target.value);
                                  }}
                                  placeholder="example@gmail.com"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                                />
                              </div>

                              <div className="space-y-1">
                                <label htmlFor="m-cccd" className="block text-xs font-medium text-stone-700">
                                  Số CCCD / CMND
                                </label>
                                <input
                                  id="m-cccd"
                                  type="text"
                                  value={cccd}
                                  onChange={(e) => {
                                    piiDirtyRef.current = true;
                                    setCccd(e.target.value);
                                  }}
                                  placeholder="12 chữ số"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs font-mono"
                                />
                              </div>

                              <div className="sm:col-span-2 space-y-1">
                                <label htmlFor="m-addr" className="block text-xs font-medium text-stone-700">
                                  Địa chỉ cư trú cụ thể
                                </label>
                                <input
                                  id="m-addr"
                                  type="text"
                                  value={detailedAddress}
                                  onChange={(e) => {
                                    piiDirtyRef.current = true;
                                    setDetailedAddress(e.target.value);
                                  }}
                                  placeholder="Số nhà, đường, phường/xã..."
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                                />
                              </div>

                              <div className="sm:col-span-2 space-y-1">
                                <label htmlFor="m-inotes" className="block text-xs font-medium text-stone-700">
                                  Ghi chú nội bộ (chỉ Ban Quản trị đọc)
                                </label>
                                <textarea
                                  id="m-inotes"
                                  rows={2}
                                  value={internalNotes}
                                  onChange={(e) => {
                                    piiDirtyRef.current = true;
                                    setInternalNotes(e.target.value);
                                  }}
                                  placeholder="Ghi chú nội bộ..."
                                  className="w-full p-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                                />
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Accordion E: Tùy chọn Nâng cao (Đời, Chi nhánh, Dòng họ nhánh ngoài & Mã hồ sơ) */}
                  <div
                    id="member-advanced-section"
                    ref={advancedSectionRef}
                    className="rounded-xl border border-dashed border-[#D8D1C4] overflow-hidden bg-stone-50/60"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection('advanced')}
                      aria-expanded={openSections.advanced}
                      className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-stone-100/70 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {openSections.advanced ? (
                          <ChevronDown className="w-4 h-4 text-stone-700 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-stone-700 truncate">
                          Tùy chọn nâng cao (Chỉnh tay Đời, Chi nhánh, Dòng họ nhánh ngoài &amp; Mã hồ sơ)
                        </span>
                      </div>
                      <span className="text-[11px] text-stone-500 shrink-0">
                        {advancedCount > 0 ? `${advancedCount} chỉnh tay` : 'Tự động'}
                      </span>
                    </button>
                    {openSections.advanced && (
                      <div className="p-4 pt-3 border-t border-[#E6E1D6] space-y-3 bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EFECE4] bg-[#FAF8F4] px-3 py-2 text-[11px] text-stone-600">
                          <span>
                            {liveAutoInference.hasLinkedSource && liveAutoInference.sourceDescription ? (
                              <>
                                Hệ thống tự nhận diện{' '}
                                <strong className="text-stone-800">
                                  {liveAutoInference.sourceDescription}
                                </strong>
                                : Đời {liveAutoInference.suggestedGeneration ?? displayGenNum}
                                {liveAutoInference.suggestedBranch
                                  ? ` · ${liveAutoInference.suggestedBranch}`
                                  : ''}
                                . Chỉ sửa bên dưới khi cần ghi đè ngoại lệ.
                              </>
                            ) : (
                              'Chưa gắn người thân liên kết — bạn có thể chọn Đời và Chi nhánh thủ công tại đây, hoặc gắn Cha/Mẹ/Vợ-Chồng/Con ở mục 2 để tự nhận diện.'
                            )}
                          </span>
                          {(manualGenOverride || manualBranchTouched) &&
                            liveAutoInference.hasLinkedSource && (
                              <button
                                type="button"
                                onClick={handleResetToAutoLineage}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-900/25 bg-white text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50 shrink-0 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                <span>Khôi phục tự động</span>
                              </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <label htmlFor="m-gen" className="block text-xs font-medium text-stone-700">
                                Đời thứ (chỉnh tay khi cần)
                              </label>
                              <span
                                className={`text-[10px] font-semibold ${
                                  manualGenOverride ? 'text-amber-800' : 'text-emerald-800'
                                }`}
                              >
                                {manualGenOverride ? 'Đang ghi đè' : 'Tự nhận diện'}
                              </span>
                            </div>
                            <input
                              id="m-gen"
                              type="number"
                              min={1}
                              max={30}
                              value={generation}
                              onChange={(e) => {
                                const val = e.target.value;
                                setGeneration(val);
                                setGenerationOverride(val);
                                setManualGenOverride(Boolean(val.trim()));
                              }}
                              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs tabular-nums"
                            />
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <label htmlFor="m-branch" className="block text-xs font-medium text-stone-700">
                                Chi nhánh
                              </label>
                              <span
                                className={`text-[10px] font-semibold ${
                                  manualBranchTouched ? 'text-amber-800' : 'text-emerald-800'
                                }`}
                              >
                                {manualBranchTouched ? 'Chỉnh tay' : 'Tự nhận diện'}
                              </span>
                            </div>
                            <input
                              id="m-branch"
                              type="text"
                              list="branchSuggestionsList"
                              value={branch}
                              onChange={(e) => {
                                setBranch(e.target.value);
                                setManualBranchTouched(true);
                              }}
                              placeholder="VD: Đinh Xuân"
                              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                            />
                            <datalist id="branchSuggestionsList">
                              {branchSuggestions.map((b) => (
                                <option key={b} value={b} />
                              ))}
                            </datalist>
                          </div>

                          <div className="space-y-1">
                            <label htmlFor="m-surname-ov" className="block text-xs font-medium text-stone-700">
                              Họ / Nhánh ngoài (dâu, rể, ngoại tộc)
                            </label>
                            <input
                              id="m-surname-ov"
                              type="text"
                              value={surnameOverride}
                              onChange={(e) => setSurnameOverride(e.target.value)}
                              placeholder="Để trống nếu thuộc dòng họ chính"
                              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-xs"
                            />
                          </div>

                          <div className="space-y-1">
                            <label htmlFor="m-id" className="block text-xs font-medium text-stone-700">
                              Mã hồ sơ (để trống tự cấp)
                            </label>
                            <input
                              id="m-id"
                              type="text"
                              value={id}
                              disabled={Boolean(editingMember)}
                              onChange={(e) => setId(e.target.value)}
                              placeholder="VD: DX0377"
                              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-xs font-mono disabled:bg-stone-100"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sticky-feel Action Footer */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#EFECE4]">
                  <button
                    type="button"
                    onClick={requestCloseModal}
                    className="min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D1C4] text-sm font-medium text-stone-700 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                  >
                    Đóng
                  </button>
                  {!editingMember && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => executeMemberSave('continue', false)}
                      className="min-h-[40px] px-4 py-2 rounded-lg border border-emerald-900/35 bg-emerald-50/70 text-emerald-950 text-sm font-medium hover:bg-emerald-100/80 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {busy ? 'Đang lưu...' : 'Lưu & Thêm tiếp'}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] px-5 py-2 rounded-lg bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {busy
                      ? 'Đang lưu...'
                      : editingMember
                        ? 'Lưu thay đổi'
                        : 'Lưu & Đóng'}
                  </button>
                </div>
              </form>
            );
          })()}

          {/* TAB 2: 2-AXIS TAGS & BRANCHES MANAGER */}
          {activeAdminTab === 'tags' && canManage && (
            <AdminTagsPanel
              tags={tags}
              tagAssignments={tagAssignments}
              members={activeMembers}
              lineageMap={lineageMap}
              isAdmin={canManage}
              onSaveTag={onSaveTag}
              onDeleteTag={onDeleteTag}
              onSaveTagAssignment={onSaveTagAssignment}
              onDeleteTagAssignment={onDeleteTagAssignment}
              onNotify={(msg) => setStatusMessage(msg)}
            />
          )}

          {/* TAB 3: 30-DAY TRASH, AUDIT LOG ROLLBACK & DUPLICATE MERGE */}
          {activeAdminTab === 'trash_audit' && canManage && (
            <AdminTrashAuditPanel
              allMembers={members}
              allMedia={media}
              marriages={marriages}
              tagAssignments={tagAssignments}
              albums={albums}
              events={events}
              auditLogs={auditLogs}
              retentionDays={retentionDays}
              isAdmin={isAdmin}
              canManage={canManage}
              onRestoreMember={onRestoreMember}
              onPurgeMember={onPurgeMember}
              onRestoreMedia={onRestoreMedia}
              onPurgeMedia={onPurgeMedia}
              onRollbackMember={onRollbackMember}
              onExecuteMerge={onExecuteMerge}
              onNotify={(msg) => setStatusMessage(msg)}
            />
          )}

          {/* TAB 4: 7-POINT HEALTH CHECK, LOCATION HYGIENE & BACKUP/CSV/GEDCOM */}
          {activeAdminTab === 'health' && canManage && (
            <div className="space-y-5">
              <AdminHealthBackupPanel
                members={activeMembers}
                marriages={marriages}
                tags={tags}
                tagAssignments={tagAssignments}
                albums={albums}
                media={activeMedia}
                events={events}
                chronicles={chronicles}
                settings={settings}
                privatePiiMap={privatePiiMap}
                lineageMap={lineageMap}
                isAdmin={isAdmin}
                canManage={canManage}
                showSystemConfig={false}
                onSaveSetting={onSaveSetting}
                onImportGedcom={onImportGedcom}
                onNotify={(msg) => setStatusMessage(msg)}
              />
              <AdminLocationHygienePanel
                members={activeMembers}
                canManage={canManage}
                onUpdateMember={(updated) => onSaveMember(updated)}
                onNotify={(msg) => setStatusMessage(msg)}
              />
            </div>
          )}

          {/* TAB 5: SYSTEM ADMINISTRATION (ADMIN TIER 4 ONLY) */}
          {activeAdminTab === 'system' && isAdmin && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2 bg-white border border-[#E6E1D6] rounded-xl p-2">
                {(
                  [
                    { id: 'config' as const, label: 'Cấu hình & Lưu trữ R2', icon: SlidersHorizontal },
                    { id: 'migrate' as const, label: 'Nạp dữ liệu v4.2 (GAS/JSON)', icon: FileJson },
                    { id: 'deploy' as const, label: 'Cầu nối GAS & 2 link PWA', icon: Globe },
                  ] as const
                ).map((sub) => {
                  const Icon = sub.icon;
                  const active = systemSubView === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSystemSubView(sub.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-700 hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {systemSubView === 'config' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleSaveSystemConfig}
                    className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4"
                  >
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                      <h3 className="font-serif text-lg font-semibold text-stone-900">
                        Cấu hình Chung Hệ thống (Bảng CauHinh)
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div className="space-y-1">
                        <label htmlFor="sys-cfg-clan" className="block text-xs font-medium text-stone-700">
                          Tên dòng họ (TenDongHo)
                        </label>
                        <input
                          id="sys-cfg-clan"
                          type="text"
                          value={clanTitleDraft}
                          onChange={(e) => setClanTitleDraft(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="sys-cfg-tagline" className="block text-xs font-medium text-stone-700">
                          Khẩu hiệu / Gia huấn (KhauHieu)
                        </label>
                        <input
                          id="sys-cfg-tagline"
                          type="text"
                          value={taglineDraft}
                          onChange={(e) => setTaglineDraft(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="sys-cfg-trashdays" className="block text-xs font-medium text-stone-700">
                          Lưu Thùng rác (ngày)
                        </label>
                        <input
                          id="sys-cfg-trashdays"
                          type="number"
                          min={7}
                          max={365}
                          value={trashDaysDraft}
                          onChange={(e) => setTrashDaysDraft(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="sys-cfg-tree" className="block text-xs font-medium text-stone-700">
                          Phả đồ mở mặc định (DefaultTreeMode)
                        </label>
                        <select
                          id="sys-cfg-tree"
                          value={defaultTreeModeDraft}
                          onChange={(e) =>
                            setDefaultTreeModeDraft(e.target.value === 'v1' ? 'v1' : 'v2')
                          }
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                        >
                          <option value="v2">Phả đồ toàn họ (Vector)</option>
                          <option value="v1">Cây 5 đời (Nội – Ngoại)</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 text-xs text-stone-500">
                      <span>
                        SchemaVersion: <strong className="font-mono text-stone-800">4.2</strong> · Tổng khóa cấu hình: {Math.max(settings.length, 1)}
                      </span>
                      <button
                        type="submit"
                        disabled={savingSystemCfg}
                        className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                      >
                        {savingSystemCfg ? 'Đang lưu...' : 'Lưu cấu hình'}
                      </button>
                    </div>
                  </form>

                  {storageConfig && (
                    <R2StorageConfigPanel
                      storageConfig={storageConfig}
                      onSaveSetting={(key, value) =>
                        onSaveSetting({ key, value, visibility: 'public' })
                      }
                      onSavedFeedback={(msg) => setStatusMessage(msg)}
                    />
                  )}
                </div>
              )}

              {/* SUB-VIEW 2: FULL 15-SHEET SCHEMA v4.2 MIGRATION */}
              {systemSubView === 'migrate' && (
                <div className="space-y-5">
                  {/* Step 1: Copy Apps Script Full Exporter */}
                  <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-stone-900">
                      Bước 1: Xuất trọn gói CSDL GIA PHẢ ĐINH XUÂN (v4.2) về Google Drive
                    </h3>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Dán hàm sau vào dự án Google Apps Script rồi bấm Chạy — tệp <span className="font-mono">.json</span> sẽ lưu thẳng trong Drive của anh/chị (không qua bên thứ ba).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 cursor-pointer"
                  >
                    {copiedSnippet ? <Check className="w-3.5 h-3.5 text-emerald-900" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSnippet ? 'Đã sao chép mã' : 'Sao chép mã xuất v4.2'}</span>
                  </button>
                </div>
                <pre className="p-3.5 rounded-lg bg-stone-900 text-stone-100 text-[11px] font-mono overflow-x-auto max-h-48">
                  {APPS_SCRIPT_V42_EXPORT_SNIPPET}
                </pre>
              </section>

              {/* Step 2: Upload .json file or paste */}
              <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Bước 2: Tải tệp .json vừa xuất (hoặc nhập CSV / URL Web App)
                </h3>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer">
                    <FileJson className="w-4 h-4" />
                    <span>Chọn tệp .json / .csv từ máy tính</span>
                    <input
                      type="file"
                      accept=".json,.csv,.txt"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>

                  <div className="flex-1 min-w-[220px] flex gap-2">
                    <input
                      type="url"
                      value={appsScriptUrl}
                      onChange={(e) => setAppsScriptUrl(e.target.value)}
                      placeholder="Hoặc dán URL https://script.google.com/macros/s/.../exec"
                      className="flex-1 min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleFetchFromAppsScript}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 cursor-pointer"
                    >
                      Tải URL
                    </button>
                  </div>
                </div>

                {fetchError && <p className="text-xs text-red-700">{fetchError}</p>}

                <textarea
                  rows={5}
                  value={rawImportText}
                  onChange={(e) => setRawImportText(e.target.value)}
                  placeholder="Hoặc dán trực tiếp nội dung JSON gói v4.2 (sheets: ThanhVien, HonNhan, The, GanThe, Album, KhoAnh, SuKien, LichSu, CauHinh) hoặc CSV..."
                  className="w-full p-3 rounded-lg border border-[#D8D1C4] text-xs font-mono"
                />

                {/* Preview & Integrity Check */}
                {importPreview && (
                  <div className="rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-stone-900">
                        Kết quả kiểm tra trước khi nạp ({importPreview.isMultiSheetBundle ? `Gói đầy đủ Schema v${importPreview.schemaVersion}` : 'Bảng đơn'})
                      </p>
                      <div className="flex items-center gap-3 text-xs">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="importMode"
                            checked={importMode === 'merge'}
                            onChange={() => setImportMode('merge')}
                          />
                          <span>Gộp bổ sung</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="importMode"
                            checked={importMode === 'replace'}
                            onChange={() => setImportMode('replace')}
                          />
                          <span>Thay thế toàn bộ</span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs tabular-nums">
                      <div className="bg-white rounded-lg p-2.5 border border-[#E6E1D6]">
                        <p className="text-stone-500">Thành viên</p>
                        <p className="font-serif text-lg font-semibold text-emerald-900">{importPreview.members.length}</p>
                      </div>
                      <div className="bg-white rounded-lg p-2.5 border border-[#E6E1D6]">
                        <p className="text-stone-500">PII tách riêng</p>
                        <p className="font-serif text-lg font-semibold text-amber-900">{importPreview.privatePii.length}</p>
                      </div>
                      <div className="bg-white rounded-lg p-2.5 border border-[#E6E1D6]">
                        <p className="text-stone-500">Hôn nhân</p>
                        <p className="font-serif text-lg font-semibold text-stone-900">{importPreview.marriages.length}</p>
                      </div>
                      <div className="bg-white rounded-lg p-2.5 border border-[#E6E1D6]">
                        <p className="text-stone-500">Thẻ / Gán thẻ</p>
                        <p className="font-serif text-lg font-semibold text-stone-900">
                          {importPreview.tags.length} / {importPreview.tagAssignments.length}
                        </p>
                      </div>
                      <div className="bg-white rounded-lg p-2.5 border border-[#E6E1D6]">
                        <p className="text-stone-500">Album / Ảnh</p>
                        <p className="font-serif text-lg font-semibold text-stone-900">
                          {importPreview.albums.length} / {importPreview.media.length}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-stone-600 tabular-nums">
                      Sự kiện: <strong>{importPreview.events.length}</strong> · Lịch sử:{' '}
                      <strong>{importPreview.chronicles.length}</strong> · Cấu hình:{' '}
                      <strong>{importPreview.settings.length}</strong> · Phân quyền &amp; Định danh:{' '}
                      <strong>{importPreview.roleBindings?.length ?? 0}</strong> · Nhật ký:{' '}
                      <strong>{importPreview.auditLogs?.length ?? 0}</strong> · Nơi an táng duy nhất:{' '}
                      <strong>{importPreview.burialLocationsCount}</strong>
                      {importPreview.orphanParentRefs > 0
                        ? ` · Cảnh báo liên kết cha/mẹ chưa có hồ sơ: ${importPreview.orphanParentRefs}`
                        : ''}
                    </p>
                    {((importPreview.deduplicatedAlbumsCount ?? 0) > 0 ||
                      (importPreview.privatizedAvatarsCount ?? 0) > 0) && (
                      <p className="text-xs text-emerald-900 font-medium">
                        Tự động tối ưu Kho ảnh:{' '}
                        {(importPreview.deduplicatedAlbumsCount ?? 0) > 0
                          ? `gộp ${importPreview.deduplicatedAlbumsCount} album trùng lặp`
                          : ''}
                        {(importPreview.deduplicatedAlbumsCount ?? 0) > 0 &&
                        (importPreview.privatizedAvatarsCount ?? 0) > 0
                          ? ' · '
                          : ''}
                        {(importPreview.privatizedAvatarsCount ?? 0) > 0
                          ? `chuyển ${importPreview.privatizedAvatarsCount} ảnh đại diện sang Riêng tư`
                          : ''}
                        .
                      </p>
                    )}

                    {/* Dry-Run Restore Diff Preview (v5.0) */}
                    {dryRunDiff && (
                      <div className="rounded-lg border border-emerald-900/20 bg-white p-3 space-y-2">
                        <p className="text-xs font-semibold text-emerald-950">
                          Dự báo thay đổi trước khi ghi (Dry-Run · Chế độ{' '}
                          {importMode === 'replace' ? 'Thay thế toàn bộ' : 'Gộp bổ sung'})
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                          {dryRunDiff.collections.map((row) => (
                            <div
                              key={row.label}
                              className="rounded border border-[#EFECE4] bg-[#FAF8F4] px-2.5 py-2"
                            >
                              <p className="font-semibold text-stone-800">{row.label}</p>
                              <p className="text-stone-600 mt-0.5">
                                <span className="text-emerald-900 font-semibold">
                                  +{row.toAdd}
                                </span>{' '}
                                mới ·{' '}
                                <span className="text-amber-900 font-semibold">
                                  ~{row.toUpdate}
                                </span>{' '}
                                sửa
                                {row.toRemove > 0 ? (
                                  <>
                                    {' '}
                                    ·{' '}
                                    <span className="text-rose-800 font-semibold">
                                      -{row.toRemove}
                                    </span>{' '}
                                    xóa
                                  </>
                                ) : null}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {importPreview.warnings.length > 0 && (
                      <ul className="text-xs text-amber-900 space-y-0.5 list-disc pl-4">
                        {importPreview.warnings.slice(0, 5).map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={busy || importPreview.members.length === 0}
                        onClick={handleExecuteImport}
                        className="px-5 py-2.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        {busy
                          ? 'Đang nạp vào hệ thống...'
                          : `Xác nhận nạp ${importPreview.members.length} thành viên & toàn bộ bảng v4.2`}
                      </button>
                    </div>
                  </div>
                )}
              </section>
                </div>
              )}

              {/* SUB-VIEW 3: PRESERVE DUAL CLOUDFLARE PAGES DOMAINS & LEGACY GAS BRIDGE */}
              {systemSubView === 'deploy' && (
                <div className="space-y-5">
                  {/* Legacy Google Apps Script Fallback Bridge */}
                  <div
                    data-testid="legacy-gas-url-section"
                    className="bg-white border border-emerald-900/20 rounded-xl p-5 sm:p-6 space-y-4 text-sm text-stone-700 leading-relaxed"
                  >
                <div className="space-y-1">
                  <h3 className="font-serif text-xl font-semibold text-stone-900">
                    Cầu nối dự phòng về Bản cũ Google Apps Script (GAS)
                  </h3>
                  <p className="text-xs text-stone-500">
                    Dán đường dẫn Web App Google Apps Script hiện đang vận hành (dạng{' '}
                    <span className="font-mono">https://script.google.com/macros/s/.../exec</span>) để hiện
                    nút mở thẳng Bản cũ trên thanh điều hướng phòng trường hợp cần đối chiếu hoặc dự phòng.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="url"
                    data-testid="legacy-gas-url-input"
                    value={legacyGasUrlDraft}
                    onChange={(e) => setLegacyGasUrlDraft(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-mono text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="save-legacy-gas-url-btn"
                    disabled={busy || !canManage}
                    onClick={async () => {
                      const raw = legacyGasUrlDraft.trim();
                      if (raw && !sanitizeLegacyGasUrl(raw)) {
                        setStatusMessage(
                          'Đường dẫn không hợp lệ. Vui lòng nhập địa chỉ HTTPS (bắt đầu bằng https://).'
                        );
                        return;
                      }
                      setBusy(true);
                      try {
                        await onSaveSetting({
                          key: LEGACY_GAS_URL_SETTING_KEY,
                          value: raw ? sanitizeLegacyGasUrl(raw) : '',
                          visibility: 'public',
                        });
                        setStatusMessage(
                          raw
                            ? 'Đã lưu đường dẫn Bản cũ Google Apps Script. Nút mở Bản cũ (GAS) đã sẵn sàng.'
                            : 'Đã gỡ đường dẫn Bản cũ Google Apps Script.'
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    Lưu link GAS cũ
                  </button>
                </div>

                {!canManage && (
                  <p className="text-[11px] text-amber-900">
                    Đăng nhập tài khoản Quản lý hoặc Quản trị (Admin) để lưu cấu hình link GAS cho toàn dòng họ.
                  </p>
                )}

                {savedLegacyGasUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-950/[0.04] border border-emerald-900/15 px-3.5 py-2.5 text-xs">
                    <span className="font-mono text-emerald-950 truncate">{savedLegacyGasUrl}</span>
                    <a
                      href={savedLegacyGasUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-emerald-900 hover:underline shrink-0"
                    >
                      Mở Bản cũ GAS ↗
                    </a>
                  </div>
                )}

                <p className="text-[11px] text-stone-500">
                  <strong>Đồng bộ dữ liệu giữa Bản cũ (Google Sheets/GAS) và Bản mới (Firestore):</strong>{' '}
                  Mở tab <strong>Nạp v4.2</strong> để sao chép đoạn mã xuất 10 bảng (bao gồm cả{' '}
                  <span className="font-mono">PhanQuyen</span>) từ GAS sang Bản mới, hoặc mở tab{' '}
                  <strong>Sức khỏe &amp; Xuất</strong> để tải bản sao lưu JSON v4.2 bất kỳ lúc nào.
                </p>
              </div>

              <div className="bg-white border border-[#E6E1D6] rounded-xl p-5 sm:p-6 space-y-5 text-sm text-stone-700 leading-relaxed">
                <div className="space-y-1">
                  <h3 className="font-serif text-xl font-semibold text-stone-900">
                    Giữ nguyên 100% hai đường dẫn Cloudflare Pages hiện có
                  </h3>
                  <p className="text-xs text-stone-500">
                    Cả phiên bản PWA và giao diện Web dùng chung một kho mã nguồn và cùng dữ liệu Firestore thời gian thực.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-4 space-y-1.5">
                    <p className="text-xs font-semibold text-emerald-900">Đường dẫn Phiên bản PWA</p>
                    <p className="font-mono text-xs text-stone-900 break-all">
                      https://dinhxuantocpha.pages.dev/
                    </p>
                    <p className="text-xs text-stone-600">
                      Tự động nhận diện màn hình di động với thanh điều hướng 5 mục ở cạnh dưới, hỗ trợ cài lên màn hình chính và đọc gia phả ngoại tuyến.
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-4 space-y-1.5">
                    <p className="text-xs font-semibold text-amber-900">Đường dẫn Giao diện Web</p>
                    <p className="font-mono text-xs text-stone-900 break-all">
                      https://giaphadinhxuan.pages.dev/
                    </p>
                    <p className="text-xs text-stone-600">
                      Hiển thị đầy đủ màn hình rộng cho máy tính bảng và máy tính bàn, dùng chung 100% dữ liệu thời gian thực từ cùng cơ sở dữ liệu Firestore.
                    </p>
                  </div>
                </div>

                <ol className="list-decimal pl-5 space-y-2.5 text-sm">
                  <li>
                    <strong>Đẩy mã nguồn lên GitHub (thao tác 1 chạm):</strong> Google AI Studio không tự động đẩy code liên tục; sau mỗi đợt nâng cấp, anh chỉ cần bấm nút <strong>GitHub / Sync to GitHub</strong> trong AI Studio để commit lên kho <span className="font-mono text-xs">BaoDoiBaoDom/GIAPHADINHXUAN</span>.
                  </li>
                  <li>
                    <strong>Cloudflare Pages tự động triển khai:</strong> Ngay khi có commit mới trên nhánh <span className="font-mono text-xs">main</span> của GitHub, cả hai dự án Cloudflare Pages là <span className="font-mono text-xs">dinhxuantocpha</span> và <span className="font-mono text-xs">giaphadinhxuan</span> sẽ tự động chạy <span className="font-mono text-xs">npm run build</span> và xuất bản thư mục <span className="font-mono text-xs">dist</span> trong ~1 phút.
                  </li>
                  <li>
                    <strong>Ứng dụng PWA trên điện thoại tự cập nhật:</strong> Các điện thoại đã cài đặt từ <span className="font-mono text-xs">https://dinhxuantocpha.pages.dev</span> sẽ tự kiểm tra Service Worker mới mỗi lần mở ứng dụng và hiển thị nút <em>&ldquo;Cập nhật ngay&rdquo;</em> để nhận bản mới nhất mà không cần gỡ cài đặt.
                  </li>
                  <li>
                    <strong>Cấp phép đăng nhập Google:</strong> Trong <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>, đảm bảo đã thêm đủ <span className="font-mono text-xs">dinhxuantocpha.pages.dev</span> và <span className="font-mono text-xs">giaphadinhxuan.pages.dev</span>.
                  </li>
                </ol>
              </div>

              {/* Ownership Migration Roadmap to thaidx86@gmail.com */}
              <div
                data-testid="ownership-migration-roadmap"
                className="bg-white border border-amber-900/25 rounded-xl p-5 sm:p-6 space-y-4 text-sm text-stone-700 leading-relaxed"
              >
                <div className="space-y-1">
                  <h3 className="font-serif text-xl font-semibold text-stone-900">
                    Lộ trình chuyển chủ sở hữu về Gmail cá nhân ({PRIMARY_OWNER_EMAIL})
                  </h3>
                  <p className="text-xs text-stone-600">
                    Hệ thống đã cấu hình sẵn <strong>Quyền Quản trị gốc kép</strong> trong <span className="font-mono">firestore.rules</span> cho cả{' '}
                    <span className="font-mono text-emerald-950">{PRIMARY_OWNER_EMAIL}</span> và{' '}
                    <span className="font-mono text-emerald-950">{BOOTSTRAP_ADMIN_EMAIL}</span> để quá trình bàn giao hoàn toàn liền mạch, không gián đoạn dữ liệu.
                  </p>
                </div>

                <ol className="list-decimal pl-5 space-y-2 text-xs sm:text-sm">
                  <li>
                    <strong>Firebase / Google Cloud IAM:</strong> Vào <em>Firebase Console → Project Settings → Users and permissions</em>, mời <span className="font-mono">{PRIMARY_OWNER_EMAIL}</span> với quyền <strong>Owner</strong>; sau khi xác nhận đăng nhập thành công trên cả Web/PWA, có thể gỡ quyền tài khoản chung cũ nếu muốn.
                  </li>
                  <li>
                    <strong>Kho mã nguồn GitHub:</strong> Chuyển hoặc fork kho mã nguồn hiện tại sang tài khoản GitHub gắn với <span className="font-mono">{PRIMARY_OWNER_EMAIL}</span> để toàn quyền kiểm soát lịch sử mã nguồn và tài liệu trong thư mục <span className="font-mono">docs/</span>.
                  </li>
                  <li>
                    <strong>Hai tên miền Cloudflare Pages:</strong> Đăng nhập Cloudflare bằng tài khoản cá nhân (hoặc thêm thành viên quản trị) cho hai dự án <span className="font-mono">dinhxuantocpha</span> &amp; <span className="font-mono">giaphadinhxuan</span> và trỏ Build về kho GitHub mới.
                  </li>
                  <li>
                    <strong>Phát triển tiếp trên AI Studio:</strong> Mở dự án bằng <span className="font-mono">{PRIMARY_OWNER_EMAIL}</span> (Share/Remix từ AI Studio hoặc import từ GitHub). Toàn bộ tài liệu hướng dẫn chi tiết từng bước nằm tại <span className="font-mono">docs/MIGRATION_TO_THAIDX86.md</span>.
                  </li>
                </ol>
              </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {photoPickerTarget && (
        <PhotoPickerModal
          open={Boolean(photoPickerTarget)}
          target={photoPickerTarget}
          initialTab={photoPickerInitialTab}
          memberId={editingMember?.id}
          memberName={fullName || editingMember?.fullName}
          currentUrl={photoPickerTarget === 'avatar' ? photoUrl : familyCoverUrl}
          allMedia={activeMedia}
          members={members}
          albums={albums}
          storageConfig={storageConfig}
          canManage={isAdmin || isManager}
          roleTier={roleTier}
          isSignedIn={Boolean(user)}
          verifiedMemberId={verifiedMemberId}
          canSaveToGallery={false}
          onSelectUrl={(url) => {
            if (photoPickerTarget === 'avatar') {
              setPhotoUrl(url);
            } else {
              setFamilyCoverUrl(url);
            }
            setPhotoPickerTarget(null);
          }}
          onClose={() => setPhotoPickerTarget(null)}
        />
      )}

      <LocationPinPickerModal
        open={Boolean(locationPickerTarget)}
        mode={locationPickerTarget ?? 'living'}
        title={
          locationPickerTarget === 'burial'
            ? `Ghim GPS / Vệ tinh mộ phần — ${fullName || editingMember?.fullName || 'Hồ sơ mới'}`
            : `Chấm vị trí Phường/Xã — ${fullName || editingMember?.fullName || 'Hồ sơ mới'}`
        }
        initialValue={locationPickerTarget === 'burial' ? burialPlace : province}
        fallbackLocationHint={hometown || birthPlace}
        onClose={() => setLocationPickerTarget(null)}
        onConfirm={(res) => {
          if (locationPickerTarget === 'burial') {
            setBurialPlace(res.formattedValue);
          } else {
            setProvince(res.formattedValue);
          }
          setLocationPickerTarget(null);
        }}
      />
    </div>
  );
};
