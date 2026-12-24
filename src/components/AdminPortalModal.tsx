import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Camera,
  Check,
  CloudUpload,
  Copy,
  FileJson,
  Globe,
  History,
  Image as ImageIcon,
  Link2,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
  Tag as TagIcon,
  Trash2,
  UserPlus,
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
  validateMemberGraphIntegrity,
  validatePrivatePiiInput,
} from '../utils/validation';
import type { MergePlanResult } from '../utils/phase4Tools';
import { AdminTagsPanel } from './AdminTagsPanel';
import { AdminHealthBackupPanel } from './AdminHealthBackupPanel';
import { AdminTrashAuditPanel } from './AdminTrashAuditPanel';
import { AdminAccountsPanel } from './AdminAccountsPanel';
import { PhotoPickerModal } from './PhotoPickerModal';
import { LEGACY_GAS_URL_SETTING_KEY, sanitizeLegacyGasUrl } from '../utils/rbacTools';
import {
  normalizeMediaLinkInput,
  sanitizeImageOrMediaUrl,
  type MediaStorageConfig,
} from '../utils/mediaTools';
import type { RelativeCreationDraft } from '../utils/relationshipEngine';

export type AdminModalTab =
  | 'account'
  | 'member'
  | 'tags'
  | 'trash_audit'
  | 'health'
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
    removedMarriageIds?: string[]
  ) => Promise<void>;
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
  const [tab, setTab] = useState<AdminModalTab>(initialTab);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [confirmDeleteMember, setConfirmDeleteMember] = useState(false);
  const [ownPhoneDraft, setOwnPhoneDraft] = useState(ownPhone);
  useEffect(() => {
    setOwnPhoneDraft(ownPhone);
  }, [ownPhone]);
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

  // Full Schema v4.2 ThanhVien editor state
  const [id, setId] = useState(editingMember?.id ?? '');
  const [fullName, setFullName] = useState(editingMember?.fullName ?? '');
  const [otherName, setOtherName] = useState(editingMember?.otherName ?? '');
  const [gender, setGender] = useState<Gender>(editingMember?.gender ?? 'male');
  const [generation, setGeneration] = useState(String(editingMember?.generation ?? 5));
  const [generationOverride, setGenerationOverride] = useState(
    editingMember?.generationOverride ? String(editingMember.generationOverride) : ''
  );
  const [surnameOverride, setSurnameOverride] = useState(editingMember?.surnameOverride ?? '');
  const [branch, setBranch] = useState(editingMember?.branch ?? 'Chi Trưởng');
  const [birthOrder, setBirthOrder] = useState(
    editingMember?.birthOrder ? String(editingMember.birthOrder) : ''
  );
  const [birthDate, setBirthDate] = useState(editingMember?.birthDate ?? '');
  const [birthYear, setBirthYear] = useState(
    editingMember?.birthYear ? String(editingMember.birthYear) : ''
  );
  const [deathDateSolar, setDeathDateSolar] = useState(editingMember?.deathDateSolar ?? '');
  const [deathYear, setDeathYear] = useState(
    editingMember?.deathYear ? String(editingMember.deathYear) : ''
  );
  const [isLiving, setIsLiving] = useState(editingMember ? editingMember.isLiving : true);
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
  const [spouseId, setSpouseId] = useState('');
  const [pendingRemovedMarriageIds, setPendingRemovedMarriageIds] = useState<string[]>([]);
  const [marriageStatus, setMarriageStatus] = useState<MarriageStatus>('married');
  const [marriageYear, setMarriageYear] = useState('');
  const [hometown, setHometown] = useState(editingMember?.hometown ?? '');
  const [birthPlace, setBirthPlace] = useState(editingMember?.birthPlace ?? '');
  const [province, setProvince] = useState(editingMember?.province ?? '');
  const [burialPlace, setBurialPlace] = useState(editingMember?.burialPlace ?? '');
  const [occupation, setOccupation] = useState(editingMember?.occupation ?? '');
  const [careerHistory, setCareerHistory] = useState(editingMember?.careerHistory ?? '');
  const [biography, setBiography] = useState(editingMember?.biography ?? '');
  const [photoUrl, setPhotoUrl] = useState(editingMember?.photoUrl ?? '');
  const [familyCoverUrl, setFamilyCoverUrl] = useState(editingMember?.familyCoverUrl ?? '');
  const [photoPickerTarget, setPhotoPickerTarget] = useState<'avatar' | 'cover' | null>(null);

  // Strictly isolated PII state (/members/{id}/private/pii)
  const [phone, setPhone] = useState(editingPrivatePii?.phone ?? '');
  const [email, setEmail] = useState(editingPrivatePii?.email ?? '');
  const [cccd, setCccd] = useState(editingPrivatePii?.cccd ?? '');
  const [detailedAddress, setDetailedAddress] = useState(
    editingPrivatePii?.detailedAddress ?? ''
  );
  const [internalNotes, setInternalNotes] = useState(editingPrivatePii?.internalNotes ?? '');

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // LOW-01: Sync form state whenever editingMember or async editingPrivatePii updates
  useEffect(() => {
    setId(editingMember?.id ?? '');
    setFullName(editingMember?.fullName ?? '');
    setOtherName(editingMember?.otherName ?? '');
    setGender(editingMember?.gender ?? 'male');
    setGeneration(String(editingMember?.generation ?? 5));
    setGenerationOverride(
      editingMember?.generationOverride ? String(editingMember.generationOverride) : ''
    );
    setSurnameOverride(editingMember?.surnameOverride ?? '');
    setBranch(editingMember?.branch ?? 'Chi Trưởng');
    setBirthOrder(editingMember?.birthOrder ? String(editingMember.birthOrder) : '');
    setBirthDate(editingMember?.birthDate ?? '');
    setBirthYear(editingMember?.birthYear ? String(editingMember.birthYear) : '');
    setDeathDateSolar(editingMember?.deathDateSolar ?? '');
    setDeathYear(editingMember?.deathYear ? String(editingMember.deathYear) : '');
    setIsLiving(editingMember ? editingMember.isLiving : true);
    setLunarMemorialDate(editingMember?.lunarMemorialDate ?? '');
    setIsLunarLeapDeath(Boolean(editingMember?.isLunarLeapDeath));
    setIsClanMemorial(Boolean(editingMember?.isClanMemorial));
    setFatherId(editingMember?.fatherId ?? '');
    setMotherId(editingMember?.motherId ?? '');
    setFatherRelation(editingMember?.fatherRelation ?? 'ruot');
    setMotherRelation(editingMember?.motherRelation ?? 'ruot');
    setSpouseId('');
    setPendingRemovedMarriageIds([]);
    setMarriageStatus('married');
    setMarriageYear('');
    setHometown(editingMember?.hometown ?? '');
    setBirthPlace(editingMember?.birthPlace ?? '');
    setProvince(editingMember?.province ?? '');
    setBurialPlace(editingMember?.burialPlace ?? '');
    setOccupation(editingMember?.occupation ?? '');
    setCareerHistory(editingMember?.careerHistory ?? '');
    setBiography(editingMember?.biography ?? '');
    setPhotoUrl(editingMember?.photoUrl ?? '');
    setFamilyCoverUrl(editingMember?.familyCoverUrl ?? '');
    setFormErrors({});
    setConfirmDeleteMember(false);
  }, [editingMember]);

  // Apply prefilled relative creation draft when creating a relative directly from a member profile
  useEffect(() => {
    if (!editingMember && initialRelativeDraft) {
      setTab('member');
      setId('');
      setFullName('');
      setOtherName('');
      setGender(initialRelativeDraft.suggestedGender);
      setGeneration(String(initialRelativeDraft.suggestedGeneration));
      setGenerationOverride('');
      setSurnameOverride('');
      setBranch(initialRelativeDraft.suggestedBranch || 'Chi Trưởng');
      setBirthOrder(String(initialRelativeDraft.suggestedBirthOrder || 1));
      setFatherId(initialRelativeDraft.suggestedFatherId ?? '');
      setMotherId(initialRelativeDraft.suggestedMotherId ?? '');
      setFatherRelation('ruot');
      setMotherRelation('ruot');
      setSpouseId(initialRelativeDraft.suggestedSpouseId ?? '');
      setPendingRemovedMarriageIds([]);
      setMarriageStatus('married');
      setMarriageYear('');
      setPhotoUrl('');
      setFamilyCoverUrl('');
      setFormErrors({});
    }
  }, [editingMember, initialRelativeDraft]);

  useEffect(() => {
    setPhone(editingPrivatePii?.phone ?? '');
    setEmail(editingPrivatePii?.email ?? '');
    setCccd(editingPrivatePii?.cccd ?? '');
    setDetailedAddress(editingPrivatePii?.detailedAddress ?? '');
    setInternalNotes(editingPrivatePii?.internalNotes ?? '');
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

  const handleMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = id.trim()
      ? sanitizeId(id.trim())
      : sanitizeId(`DX0${generation}${Date.now().toString(36).slice(-4).toUpperCase()}`);

    const removedSpouseSet = new Set(
      marriages
        .filter((mr) => pendingRemovedMarriageIds.includes(mr.id))
        .map((mr) => (mr.husbandId === cleanId ? mr.wifeId : mr.husbandId))
    );
    const preservedSpouseIds = (editingMember?.spouseIds ?? []).filter(
      (sid) => !removedSpouseSet.has(sid) && sid !== cleanId
    );
    const nextSpouseIds = spouseId
      ? [...new Set([...preservedSpouseIds, spouseId])]
      : preservedSpouseIds;

    const normalizedAvatar = photoUrl.trim()
      ? sanitizeImageOrMediaUrl(normalizeMediaLinkInput(photoUrl.trim(), 'image').url)
      : '';
    const normalizedCover = familyCoverUrl.trim()
      ? sanitizeImageOrMediaUrl(normalizeMediaLinkInput(familyCoverUrl.trim(), 'image').url)
      : '';

    const candidate: Member = {
      id: cleanId,
      fullName: fullName.trim(),
      otherName: otherName.trim() || undefined,
      gender,
      generation: Number(generationOverride || generation),
      generationOverride: generationOverride ? Number(generationOverride) : undefined,
      surnameOverride: surnameOverride.trim() || undefined,
      branch: branch.trim(),
      birthOrder: birthOrder ? Number(birthOrder) : undefined,
      birthDate: birthDate.trim() || undefined,
      birthYear: birthYear ? Number(birthYear) : undefined,
      deathDateSolar: !isLiving ? deathDateSolar.trim() || undefined : undefined,
      deathYear: !isLiving && deathYear ? Number(deathYear) : undefined,
      lunarMemorialDate: !isLiving ? lunarMemorialDate.trim() || undefined : undefined,
      isLunarLeapDeath: !isLiving ? isLunarLeapDeath : false,
      isClanMemorial: !isLiving ? isClanMemorial : false,
      isLiving,
      fatherId: fatherId || undefined,
      motherId: motherId || undefined,
      fatherRelation: fatherId ? fatherRelation : undefined,
      motherRelation: motherId ? motherRelation : undefined,
      spouseIds: nextSpouseIds,
      hometown: hometown.trim() || undefined,
      birthPlace: birthPlace.trim() || undefined,
      province: province.trim() || undefined,
      burialPlace: !isLiving ? burialPlace.trim() || undefined : undefined,
      occupation: occupation.trim() || undefined,
      careerHistory: careerHistory.trim() || undefined,
      biography: biography.trim() || undefined,
      photoUrl: normalizedAvatar || undefined,
      familyCoverUrl: normalizedCover || undefined,
      version: (editingMember?.version ?? 0) + 1,
      visibility: 'public',
    };

    const validation = validateMemberGraphIntegrity(candidate, members, {
      isEdit: Boolean(editingMember),
      spouseIds: nextSpouseIds,
    });
    const piiCandidate: MemberPrivatePii | undefined =
      phone.trim() || email.trim() || cccd.trim() || detailedAddress.trim() || internalNotes.trim()
        ? {
            memberId: cleanId,
            phone: phone.trim() || undefined,
            email: email.trim() || undefined,
            cccd: cccd.trim() || undefined,
            detailedAddress: detailedAddress.trim() || undefined,
            internalNotes: internalNotes.trim() || undefined,
          }
        : undefined;
    const piiValidation = piiCandidate ? validatePrivatePiiInput(piiCandidate) : { valid: true, errors: {} };

    if (!validation.valid || !piiValidation.valid) {
      setFormErrors({ ...validation.errors, ...piiValidation.errors });
      return;
    }

    const newMarriage: Marriage | undefined = spouseId
      ? {
          id: sanitizeId(`HN_${cleanId}_${spouseId}`),
          husbandId: gender === 'male' ? cleanId : spouseId,
          wifeId: gender === 'female' ? cleanId : spouseId,
          status: marriageStatus,
          marriageYear: marriageYear ? Number(marriageYear) : undefined,
          order: existingMemberMarriages.length + 1,
          visibility: 'public',
        }
      : undefined;

    setBusy(true);
    setFormErrors({});
    try {
      await onSaveMember(candidate, piiCandidate, newMarriage, pendingRemovedMarriageIds);
      setSpouseId('');
      setPendingRemovedMarriageIds([]);
      setMarriageYear('');
      setStatusMessage(
        canManage || effectiveRoleTier === 'verified_member'
          ? `Đã lưu hồ sơ ${candidate.fullName} và đồng bộ Cloud Firestore.`
          : `Đã lưu hồ sơ ${candidate.fullName} trên trình duyệt hiện tại (đăng nhập tài khoản đã xác thực hoặc Quản lý để đồng bộ Cloud).`
      );
      if (!editingMember) {
        onClearRelativeDraft?.();
        setId('');
        setFullName('');
        setOtherName('');
        setBirthYear('');
        setDeathYear('');
        setOccupation('');
        setCareerHistory('');
        setBiography('');
        setPhotoUrl('');
        setFamilyCoverUrl('');
        setPhone('');
        setEmail('');
        setCccd('');
        setDetailedAddress('');
        setInternalNotes('');
      }
    } catch {
      setStatusMessage('Không thể lưu hồ sơ lên Cloud Firestore. Dữ liệu đã được hoàn tác an toàn.');
    } finally {
      setBusy(false);
    }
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-[#F9F7F2] border border-[#E6E1D6] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-white border-b border-[#E6E1D6]">
          <div>
            <h2
              id="admin-modal-title"
              className="font-serif text-xl sm:text-2xl font-semibold text-stone-900"
            >
              Quản trị &amp; Đồng bộ Dữ liệu (v5.3)
            </h2>
            <p className="text-xs text-stone-500">
              Phân quyền 4 cấp · Vùng chỉnh sửa 5 đời · Đồng bộ Firestore chuẩn Schema v4.2/v5.3 · Tách riêng vùng PII bảo mật
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ Quản trị"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-[#E6E1D6] flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'account', label: 'Tài khoản', icon: ShieldCheck },
              {
                id: 'member',
                label: editingMember ? 'Sửa hồ sơ' : 'Thành viên',
                icon: UserPlus,
              },
              { id: 'tags', label: 'Thẻ & Chi', icon: TagIcon },
              {
                id: 'trash_audit',
                label: trashCount > 0 ? `Rác & Nhật ký (${trashCount})` : 'Rác & Nhật ký',
                icon: History,
              },
              { id: 'health', label: 'Sức khỏe & Xuất', icon: Activity },
              { id: 'migrate', label: 'Nạp v4.2', icon: FileJson },
              { id: 'deploy', label: '2 link PWA', icon: Globe },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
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
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {statusMessage && (
            <div
              role="status"
              className="rounded-xl border border-emerald-900/25 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-950 font-medium"
            >
              {statusMessage}
            </div>
          )}

          {/* TAB 1: ACCOUNT, 3-TIER RBAC VERIFICATION & EDIT REQUESTS */}
          {tab === 'account' && (
            <div className="space-y-6">
              <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-serif text-lg font-semibold text-stone-900">
                        {user ? user.displayName || user.email : 'Đăng nhập Ban Liên lạc & Thành viên'}
                      </h3>
                      <span
                        data-testid="role-tier-badge"
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          effectiveRoleTier === 'admin'
                            ? 'bg-emerald-50 border-emerald-900/25 text-emerald-950'
                            : effectiveRoleTier === 'manager'
                              ? 'bg-sky-50 border-sky-900/25 text-sky-950'
                              : effectiveRoleTier === 'verified_member'
                                ? 'bg-amber-50 border-amber-900/25 text-amber-950'
                                : 'bg-stone-100 border-stone-300 text-stone-700'
                        }`}
                      >
                        {formatRoleTierLabel(effectiveRoleTier)}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600">
                      {user
                        ? effectiveRoleTier === 'admin'
                          ? `Tài khoản Quản trị viên (${user.email}) · Toàn quyền phân quyền 4 cấp, biên tập gia phả, duyệt xác thực, mở xem PII & đồng bộ Firestore.`
                          : effectiveRoleTier === 'manager'
                            ? `Tài khoản Quản lý (${user.email}) · Được chỉnh sửa toàn diện hồ sơ, sự kiện, tư liệu, hỗ trợ Admin phê duyệt xác thực & quản lý nhật ký.`
                            : effectiveRoleTier === 'verified_member'
                              ? `Tài khoản Người dùng xác thực (${user.email}) · Đã liên kết chính chủ hồ sơ ${verifiedMemberId}, được tự cập nhật Trang Hồ sơ cá nhân, quản lý giao diện và xem tư liệu nội bộ.`
                              : `Đang đăng nhập (${user.email}) · Bạn có thể gửi yêu cầu xác thực chính chủ hồ sơ bên dưới để mở khóa Trang Hồ sơ cá nhân.`
                        : 'Mô hình phân quyền 4 cấp kế thừa bản GAS: Khách (Guest) → Người dùng (User) → Quản lý (Manager) → Quản trị viên (Admin).'}
                    </p>
                  </div>

                  {user ? (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Đăng xuất</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Đăng nhập bằng Google</span>
                    </button>
                  )}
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

                {user && canManage && (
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
                            'Đã đồng bộ trọn bộ dữ liệu v5.1 lên Cloud Firestore thành công.'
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

              {/* Unified Identified Accounts & 4-Tier GAS RBAC Directory */}
              {onSaveRoleBinding && onDeleteRoleBinding && (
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

          {/* TAB 2: FULL 40-FIELD MEMBER & ISOLATED PII EDITOR */}
          {tab === 'member' && (
            <form
              onSubmit={handleMemberSubmit}
              className="bg-white border border-[#E6E1D6] rounded-xl p-5 sm:p-6 space-y-6"
            >
              <div className="flex items-center justify-between gap-4 border-b border-[#EFECE4] pb-3">
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  {editingMember
                    ? `Chỉnh sửa hồ sơ ${editingMember.fullName} (Schema v4.2)`
                    : 'Thêm thành viên mới (Schema v4.2)'}
                </h3>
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

              {!editingMember && initialRelativeDraft && (
                <div
                  data-testid="relative-draft-banner"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-900/25 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950"
                >
                  <div className="flex items-center gap-2">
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
                        ? ' Sau khi lưu, hệ thống tự động gán làm Cha/Mẹ cho hồ sơ gốc.'
                        : ''}
                    </span>
                  </div>
                  {onClearRelativeDraft && (
                    <button
                      type="button"
                      onClick={onClearRelativeDraft}
                      className="text-emerald-900 font-semibold hover:underline cursor-pointer"
                    >
                      Hủy liên kết sẵn
                    </button>
                  )}
                </div>
              )}

              {Object.keys(formErrors).length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 space-y-1"
                >
                  <p className="font-semibold">
                    Chưa thể lưu hồ sơ — vui lòng kiểm tra lại các ràng buộc phả hệ sau:
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {Object.values(formErrors).map((msg, idx) => (
                      <li key={idx}>{msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Group 1: Identity */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                  1. Định danh & Thế thứ
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div className="space-y-1">
                    <label htmlFor="m-fullname" className="block text-xs font-medium text-stone-700">
                      Họ và tên (HoTen) *
                    </label>
                    <input
                      id="m-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                    {formErrors.fullName && (
                      <p className="text-xs text-red-700">{formErrors.fullName}</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="m-othername" className="block text-xs font-medium text-stone-700">
                      Tên khác / Tên húy (TenKhac)
                    </label>
                    <input
                      id="m-othername"
                      type="text"
                      value={otherName}
                      onChange={(e) => setOtherName(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="m-id" className="block text-xs font-medium text-stone-700">
                      Mã hồ sơ (ID — để trống tự tạo)
                    </label>
                    <input
                      id="m-id"
                      type="text"
                      value={id}
                      disabled={Boolean(editingMember)}
                      onChange={(e) => setId(e.target.value)}
                      placeholder="VD: DX0377"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm font-mono disabled:bg-stone-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="m-gender" className="block text-xs font-medium text-stone-700">
                      Giới tính (GioiTinh)
                    </label>
                    <select
                      id="m-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value as Gender)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                    >
                      <option value="male">Nam</option>
                      <option value="female">Nữ</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor="m-gen" className="block text-xs font-medium text-stone-700">
                        Đời thứ
                      </label>
                      <input
                        id="m-gen"
                        type="number"
                        min={1}
                        max={30}
                        value={generation}
                        onChange={(e) => setGeneration(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="m-gen-ov" className="block text-xs font-medium text-stone-700">
                        DoiGhiDe
                      </label>
                      <input
                        id="m-gen-ov"
                        type="number"
                        min={1}
                        max={30}
                        value={generationOverride}
                        onChange={(e) => setGenerationOverride(e.target.value)}
                        placeholder="Tùy chọn"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor="m-branch" className="block text-xs font-medium text-stone-700">
                        Chi nhánh
                      </label>
                      <input
                        id="m-branch"
                        type="text"
                        value={branch}
                        onChange={(e) => setBranch(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="m-order" className="block text-xs font-medium text-stone-700">
                        Con thứ
                      </label>
                      <input
                        id="m-order"
                        type="number"
                        min={1}
                        max={30}
                        value={birthOrder}
                        onChange={(e) => setBirthOrder(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                    <label htmlFor="m-surname-ov" className="block text-xs font-medium text-stone-700">
                      Dòng họ ghi đè (DongHoGhiDe — dùng cho dâu/rể hoặc nhánh ngoại)
                    </label>
                    <input
                      id="m-surname-ov"
                      type="text"
                      value={surnameOverride}
                      onChange={(e) => setSurnameOverride(e.target.value)}
                      placeholder="Để trống nếu mặc định họ Đinh Xuân"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Group 2: Dates, Status, Lunar Leap & Clan Memorial */}
              <div className="space-y-3 pt-4 border-t border-[#EFECE4]">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                  2. Ngày sinh, Trạng thái & Ngày giỗ
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="space-y-1">
                    <label htmlFor="m-bdate" className="block text-xs font-medium text-stone-700">
                      Ngày sinh (NgaySinh)
                    </label>
                    <input
                      id="m-bdate"
                      type="text"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      placeholder="dd/mm/yyyy"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="m-byear" className="block text-xs font-medium text-stone-700">
                      Năm sinh (NamSinh)
                    </label>
                    <input
                      id="m-byear"
                      type="number"
                      value={birthYear}
                      onChange={(e) => setBirthYear(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="m-status" className="block text-xs font-medium text-stone-700">
                      Trạng thái (TrangThai)
                    </label>
                    <select
                      id="m-status"
                      value={isLiving ? 'living' : 'deceased'}
                      onChange={(e) => setIsLiving(e.target.value === 'living')}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                    >
                      <option value="living">Còn sống</option>
                      <option value="deceased">Đã khuất</option>
                    </select>
                  </div>

                  {!isLiving && (
                    <>
                      <div className="space-y-1">
                        <label htmlFor="m-dsolar" className="block text-xs font-medium text-stone-700">
                          Ngày mất Dương lịch (NgayMat_Duong)
                        </label>
                        <input
                          id="m-dsolar"
                          type="text"
                          value={deathDateSolar}
                          onChange={(e) => setDeathDateSolar(e.target.value)}
                          placeholder="dd/mm/yyyy"
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="m-dyear" className="block text-xs font-medium text-stone-700">
                          Năm mất
                        </label>
                        <input
                          id="m-dyear"
                          type="number"
                          value={deathYear}
                          onChange={(e) => setDeathYear(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                        />
                        {formErrors.deathYear && (
                          <p className="text-xs text-red-700">{formErrors.deathYear}</p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="m-lunar" className="block text-xs font-medium text-stone-700">
                          Ngày mất Âm lịch (NgayMat_Am)
                        </label>
                        <input
                          id="m-lunar"
                          type="text"
                          value={lunarMemorialDate}
                          onChange={(e) => setLunarMemorialDate(e.target.value)}
                          placeholder="VD: 20/07 ÂL"
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                        />
                      </div>
                      <div className="sm:col-span-3 flex flex-wrap items-center gap-6 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isLunarLeapDeath}
                            onChange={(e) => setIsLunarLeapDeath(e.target.checked)}
                            className="w-4 h-4 accent-emerald-900"
                          />
                          <span>Tháng nhuận âm lịch (NgayMat_NhuanAm)</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isClanMemorial}
                            onChange={(e) => setIsClanMemorial(e.target.checked)}
                            className="w-4 h-4 accent-emerald-900"
                          />
                          <span>Tổ chức Giỗ chung dòng họ (ToChucGioDongHo)</span>
                        </label>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Group 3: Lineage & HonNhan */}
              <div className="space-y-3 pt-4 border-t border-[#EFECE4]">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                  3. Liên kết Cha Mẹ (QuanHeCha/Me) & Hôn nhân (HonNhan)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="flex gap-2">
                    <div className="flex-1 space-y-1">
                      <label htmlFor="m-father" className="block text-xs font-medium text-stone-700">
                        Cha (Cha_ID)
                      </label>
                      <select
                        id="m-father"
                        value={fatherId}
                        onChange={(e) => setFatherId(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                      >
                        <option value="">Chưa liên kết</option>
                        {activeMembers
                          .filter((m) => m.gender === 'male' && m.id !== editingMember?.id)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              Đời {m.generation} · {m.fullName}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="w-28 space-y-1">
                      <label htmlFor="m-frel" className="block text-xs font-medium text-stone-700">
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

                  <div className="flex gap-2">
                    <div className="flex-1 space-y-1">
                      <label htmlFor="m-mother" className="block text-xs font-medium text-stone-700">
                        Mẹ (Me_ID)
                      </label>
                      <select
                        id="m-mother"
                        value={motherId}
                        onChange={(e) => setMotherId(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                      >
                        <option value="">Chưa liên kết</option>
                        {activeMembers
                          .filter((m) => m.gender === 'female' && m.id !== editingMember?.id)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              Đời {m.generation} · {m.fullName}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="w-28 space-y-1">
                      <label htmlFor="m-mrel" className="block text-xs font-medium text-stone-700">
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

                  <div className="space-y-1">
                    <label htmlFor="m-spouse" className="block text-xs font-medium text-stone-700">
                      {editingMember ? 'Thêm phối ngẫu mới (HonNhan)' : 'Phối ngẫu (HonNhan)'}
                    </label>
                    <select
                      id="m-spouse"
                      value={spouseId}
                      onChange={(e) => setSpouseId(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                    >
                      <option value="">Không thêm mới</option>
                      {activeMembers
                        .filter((m) => m.id !== editingMember?.id)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            Đời {m.generation} · {m.fullName}
                          </option>
                        ))}
                    </select>
                    {formErrors.spouseIds && (
                      <p className="text-xs text-red-700">{formErrors.spouseIds}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor="m-mstatus" className="block text-xs font-medium text-stone-700">
                        Tình trạng hôn nhân
                      </label>
                      <select
                        id="m-mstatus"
                        value={marriageStatus}
                        onChange={(e) => setMarriageStatus(e.target.value as MarriageStatus)}
                        className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D8D1C4] text-xs bg-white"
                      >
                        <option value="married">Đang kết hôn</option>
                        <option value="first_wife">Vợ cả (Đa thê - xưa)</option>
                        <option value="concubine">Vợ thứ / Kế thất (Đa thê - xưa)</option>
                        <option value="remarried">Tái hôn (sau khi vợ/chồng mất)</option>
                        <option value="widowed">Góa (vợ/chồng đã mất)</option>
                        <option value="divorced">Đã ly hôn</option>
                        <option value="separated">Ly thân</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="m-myear" className="block text-xs font-medium text-stone-700">
                        Năm kết hôn
                      </label>
                      <input
                        id="m-myear"
                        type="number"
                        value={marriageYear}
                        onChange={(e) => setMarriageYear(e.target.value)}
                        placeholder="VD: 1986"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </div>
                  </div>
                </div>

                {editingMember && existingMemberMarriages.length > 0 && (
                  <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3 space-y-2">
                    <p className="text-xs font-semibold text-stone-700">
                      Hôn nhân đang liên kết ({existingMemberMarriages.length} — được bảo toàn khi lưu):
                    </p>
                    <ul className="space-y-1.5">
                      {existingMemberMarriages.map((mr) => {
                        const partnerId =
                          mr.husbandId === editingMember.id ? mr.wifeId : mr.husbandId;
                        const partner = activeMembers.find((m) => m.id === partnerId);
                        return (
                          <li
                            key={mr.id}
                            className="flex items-center justify-between gap-2 text-xs bg-white border border-[#EFECE4] rounded-md px-3 py-1.5"
                          >
                            <span className="text-stone-800">
                              <strong>{partner?.fullName ?? partnerId}</strong> ·{' '}
                              {formatMarriageStatusLabel(mr.status)}
                              {mr.marriageYear ? ` (${mr.marriageYear})` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingRemovedMarriageIds((prev) => [...prev, mr.id])
                              }
                              className="text-rose-700 hover:underline font-medium cursor-pointer"
                            >
                              Gỡ liên kết
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* Group 4: Geography, Burial, Career & Bio */}
              <div className="space-y-3 pt-4 border-t border-[#EFECE4]">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                  4. Quê quán, Mộ phần, Công việc & Tiểu sử
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label htmlFor="m-hometown" className="block text-xs font-medium text-stone-700">
                      Quê quán (QueQuan)
                    </label>
                    <input
                      id="m-hometown"
                      type="text"
                      value={hometown}
                      onChange={(e) => setHometown(e.target.value)}
                      placeholder="VD: Xã Xuân Hòa, Nam Đàn"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="m-bplace" className="block text-xs font-medium text-stone-700">
                      Nơi sinh (NoiSinh)
                    </label>
                    <input
                      id="m-bplace"
                      type="text"
                      value={birthPlace}
                      onChange={(e) => setBirthPlace(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="m-prov" className="block text-xs font-medium text-stone-700">
                      Tỉnh / Thành phố (TinhThanh)
                    </label>
                    <input
                      id="m-prov"
                      type="text"
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="m-occ" className="block text-xs font-medium text-stone-700">
                      Công việc (CongViec)
                    </label>
                    <input
                      id="m-occ"
                      type="text"
                      value={occupation}
                      onChange={(e) => setOccupation(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                  {!isLiving && (
                    <div className="sm:col-span-2 space-y-1">
                      <label htmlFor="m-burial" className="block text-xs font-medium text-stone-700">
                        Nơi an táng (NoiAnTang — hỗ trợ kèm link Google Maps hoặc tọa độ GPS)
                      </label>
                      <input
                        id="m-burial"
                        type="text"
                        list="burialLocationsList"
                        value={burialPlace}
                        onChange={(e) => setBurialPlace(e.target.value)}
                        placeholder="VD: Nghĩa trang xã Xuân Hòa — https://maps.app.goo.gl/..."
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                      <datalist id="burialLocationsList">
                        {burialPlaceSuggestions.map((place) => (
                          <option key={place} value={place} />
                        ))}
                      </datalist>
                    </div>
                  )}
                  <div className="sm:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3">
                      <span className="block text-xs font-medium text-stone-700">
                        Ảnh đại diện (Tải từ máy hoặc chọn trong Kho ảnh)
                      </span>
                      <div className="flex items-center gap-3">
                        {photoUrl ? (
                          <img
                            src={sanitizeImageOrMediaUrl(normalizeMediaLinkInput(photoUrl, 'image').url)}
                            alt="Xem trước ảnh đại diện"
                            className="w-12 h-12 rounded-full object-cover border border-[#D8D1C4] shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full border border-dashed border-[#D8D1C4] bg-white flex items-center justify-center text-stone-400 shrink-0">
                            <Camera className="w-5 h-5" aria-hidden="true" />
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPhotoPickerTarget('avatar')}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-emerald-900/25 bg-white text-xs font-medium text-emerald-950 hover:bg-emerald-50 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                            <span>{photoUrl ? 'Đổi ảnh đại diện' : 'Chọn kho / Tải ảnh'}</span>
                          </button>
                          {photoUrl && (
                            <button
                              type="button"
                              onClick={() => setPhotoUrl('')}
                              className="min-h-[36px] px-2.5 rounded-lg text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              Gỡ ảnh
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3">
                      <span className="block text-xs font-medium text-stone-700">
                        Ảnh bìa tường hồ sơ (Tải từ máy hoặc chọn trong Kho ảnh)
                      </span>
                      <div className="flex items-center gap-3">
                        {familyCoverUrl ? (
                          <img
                            src={sanitizeImageOrMediaUrl(
                              normalizeMediaLinkInput(familyCoverUrl, 'image').url
                            )}
                            alt="Xem trước ảnh bìa"
                            className="w-20 h-12 rounded-lg object-cover border border-[#D8D1C4] shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-12 rounded-lg border border-dashed border-[#D8D1C4] bg-white flex items-center justify-center text-stone-400 shrink-0">
                            <ImageIcon className="w-5 h-5" aria-hidden="true" />
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPhotoPickerTarget('cover')}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-emerald-900/25 bg-white text-xs font-medium text-emerald-950 hover:bg-emerald-50 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                            <span>{familyCoverUrl ? 'Đổi ảnh bìa' : 'Chọn kho / Tải ảnh'}</span>
                          </button>
                          {familyCoverUrl && (
                            <button
                              type="button"
                              onClick={() => setFamilyCoverUrl('')}
                              className="min-h-[36px] px-2.5 rounded-lg text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              Gỡ ảnh bìa
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="m-career" className="block text-xs font-medium text-stone-700">
                      Quá trình công tác (QuaTrinhCongTac)
                    </label>
                    <textarea
                      id="m-career"
                      rows={2}
                      value={careerHistory}
                      onChange={(e) => setCareerHistory(e.target.value)}
                      className="w-full p-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="m-bio" className="block text-xs font-medium text-stone-700">
                      Tiểu sử & Ghi chú công khai (GhiChu)
                    </label>
                    <textarea
                      id="m-bio"
                      rows={3}
                      value={biography}
                      onChange={(e) => setBiography(e.target.value)}
                      className="w-full p-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Group 5: Strictly Isolated PII Subcollection */}
              <div className="rounded-xl border border-amber-900/25 bg-[#FAF8F4] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                  <Lock className="w-4 h-4 text-amber-900" aria-hidden="true" />
                  <span>
                    5. Thông tin cá nhân bảo mật — lưu tách riêng vào /members/{'{id}'}/private/pii (không công khai)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Số điện thoại (SoDienThoai)"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                  />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Gmail / Email"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                  />
                  <input
                    type="text"
                    value={cccd}
                    onChange={(e) => setCccd(e.target.value)}
                    placeholder="Số CCCD"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={detailedAddress}
                    onChange={(e) => setDetailedAddress(e.target.value)}
                    placeholder="Địa chỉ chi tiết (DiaChiChiTiet)"
                    className="sm:col-span-3 w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                  />
                  <textarea
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Ghi chú nội bộ chỉ Ban Quản trị đọc (GhiChuNoiBo)"
                    className="sm:col-span-3 w-full p-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-[#D8D1C4] text-sm font-medium text-stone-700 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-lg bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Đang lưu...' : 'Lưu hồ sơ & Bảo mật PII'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2B: 2-AXIS TAGS & BRANCHES MANAGER */}
          {tab === 'tags' && (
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

          {/* TAB 2C: 30-DAY TRASH, AUDIT LOG ROLLBACK & DUPLICATE MERGE */}
          {tab === 'trash_audit' && (
            <AdminTrashAuditPanel
              allMembers={members}
              allMedia={media}
              marriages={marriages}
              tagAssignments={tagAssignments}
              albums={albums}
              events={events}
              auditLogs={auditLogs}
              retentionDays={retentionDays}
              isAdmin={canManage}
              onRestoreMember={onRestoreMember}
              onPurgeMember={onPurgeMember}
              onRestoreMedia={onRestoreMedia}
              onPurgeMedia={onPurgeMedia}
              onRollbackMember={onRollbackMember}
              onExecuteMerge={onExecuteMerge}
              onNotify={(msg) => setStatusMessage(msg)}
            />
          )}

          {/* TAB 2D: 7-POINT HEALTH CHECK, BACKUP v4.2, CSV/GEDCOM & SYSTEM SETTINGS */}
          {tab === 'health' && (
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
              isAdmin={canManage}
              onSaveSetting={onSaveSetting}
              onImportGedcom={onImportGedcom}
              onNotify={(msg) => setStatusMessage(msg)}
            />
          )}

          {/* TAB 3: FULL 15-SHEET SCHEMA v4.2 MIGRATION */}
          {tab === 'migrate' && (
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

          {/* TAB 4: PRESERVE DUAL CLOUDFLARE PAGES DOMAINS & LEGACY GAS BRIDGE */}
          {tab === 'deploy' && (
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
      </div>

      {photoPickerTarget && (
        <PhotoPickerModal
          open={Boolean(photoPickerTarget)}
          target={photoPickerTarget}
          memberId={editingMember?.id}
          memberName={fullName || editingMember?.fullName}
          currentUrl={photoPickerTarget === 'avatar' ? photoUrl : familyCoverUrl}
          allMedia={activeMedia}
          storageConfig={storageConfig}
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
    </div>
  );
};
