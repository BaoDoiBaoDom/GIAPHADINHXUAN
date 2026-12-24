import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  GitBranch,
  Heart,
  Image as ImageIcon,
  Link2,
  Lock,
  LogIn,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ClanEvent,
  ClanTag,
  DocumentCategory,
  LineageInfo,
  Marriage,
  MarriageStatus,
  MediaItem,
  MediaType,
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
} from '../utils/genealogy';
import { getAncestorChain } from '../utils/treeV2';
import { analyzeKinshipV6 } from '../utils/kinship';
import { buildProfileZaloSummary, splitBurialLocation } from '../utils/x4Tools';
import {
  DOC_CATEGORY_LABELS,
  detectDocumentFormat,
  detectMediaSource,
  formatDocCategoryLabel,
  getMediaThumbnailUrl,
  isDocumentMedia,
  isVideoMedia,
} from '../utils/phase3Tools';
import {
  isSafeDataImageUrl,
  normalizeMediaLinkInput,
  sanitizeImageOrMediaUrl,
  type MediaStorageConfig,
} from '../utils/mediaTools';
import type { RelativeCreationRole } from '../utils/relationshipEngine';
import { formatRoleTierLabel } from '../utils/syncEngine';
import { sanitizeId, validateEditRequestNote } from '../utils/validation';
import { MemberAvatar } from './MemberAvatar';
import { PhotoPickerModal } from './PhotoPickerModal';

type ProfileWallTab = 'about' | 'family' | 'timeline' | 'media' | 'manage';

interface ProfileViewProps {
  member: Member;
  members: Member[];
  marriages: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  memberTags: ClanTag[];
  memberMedia: MediaItem[];
  allMedia?: MediaItem[];
  storageConfig?: MediaStorageConfig;
  events: ClanEvent[];
  canEditDirectly: boolean;
  canViewPrivatePii?: boolean;
  isSignedIn?: boolean;
  roleTier?: UserRoleTier;
  privatePii: MemberPrivatePii | null;
  myMemberId?: string;
  viewCount?: number;
  onLoadPrivatePii?: (memberId: string) => Promise<void>;
  onQuickAttachMedia?: (item: MediaItem) => Promise<void>;
  onQuickChangePhoto?: (
    memberId: string,
    target: 'avatar' | 'cover',
    url: string,
    alsoAddToGallery?: boolean
  ) => Promise<void>;
  onSelfUpdateProfile?: (member: Member, pii?: MemberPrivatePii) => Promise<void>;
  onDeleteMember?: (memberId: string) => Promise<void>;
  onAddNewMember?: () => void;
  onCreateRelative?: (anchor: Member, role: RelativeCreationRole) => void;
  onLinkParentChild?: (
    parentId: string,
    childId: string,
    parentRole: 'father' | 'mother',
    relationType?: ParentRelationType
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
  storageConfig,
  events,
  canEditDirectly,
  canViewPrivatePii,
  isSignedIn = false,
  roleTier = 'guest',
  privatePii,
  myMemberId,
  viewCount,
  onLoadPrivatePii,
  onQuickAttachMedia,
  onQuickChangePhoto,
  onSelfUpdateProfile,
  onDeleteMember,
  onAddNewMember,
  onCreateRelative,
  onLinkParentChild,
  onUnlinkParentChild,
  onLinkSpouse,
  onUpdateMarriage,
  onUnlinkSpouse,
  onSignIn,
  onOpenVerification,
  onSelectProfile,
  onOpenTree,
  onOpenKinshipWith,
  onOpenGalleryForMember,
  onEditMember,
  onSubmitSuggestion,
  onBackHome,
}) => {
  const [wallTab, setWallTab] = useState<ProfileWallTab>('about');
  // Photo Picker Modal state (avatar | cover, instant save or populate manage draft)
  const [photoPickerState, setPhotoPickerState] = useState<{
    open: boolean;
    target: 'avatar' | 'cover';
    mode: 'instant' | 'draft';
  }>({ open: false, target: 'avatar', mode: 'instant' });

  // Inline Smart Kinship Analyzer state (auto-analyzes logged-in user vs viewed profile)
  const [showInlineKinship, setShowInlineKinship] = useState(false);
  const [manualKinshipViewerId, setManualKinshipViewerId] = useState('');

  // Tab Gia đình inline Relationship Workbench state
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
  const [editingMarriageId, setEditingMarriageId] = useState<string | null>(null);
  const [editMarriageStatus, setEditMarriageStatus] = useState<MarriageStatus>('married');
  const [editMarriageYear, setEditMarriageYear] = useState('');
  const [editDivorceYear, setEditDivorceYear] = useState('');
  const [editMarriageNote, setEditMarriageNote] = useState('');
  const [showLinkChildBox, setShowLinkChildBox] = useState(false);
  const [pickChildId, setPickChildId] = useState('');
  const [showSuggestBox, setShowSuggestBox] = useState(false);
  const [suggestNote, setSuggestNote] = useState('');
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [suggestDone, setSuggestDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [revealPii, setRevealPii] = useState(false);
  const [loadingPii, setLoadingPii] = useState(false);

  // Quick-attach archival document / media state
  const [showQuickAttach, setShowQuickAttach] = useState(false);
  const [attachType, setAttachType] = useState<MediaType>('image');
  const [attachTitle, setAttachTitle] = useState('');
  const [attachUrl, setAttachUrl] = useState('');
  const [attachVisibility, setAttachVisibility] = useState<MediaVisibility>('public');
  const [attachDocCategory, setAttachDocCategory] =
    useState<DocumentCategory>('GIA_PHA_CO');
  const [attachYear, setAttachYear] = useState('');
  const [attachSaving, setAttachSaving] = useState(false);
  const [attachNotice, setAttachNotice] = useState<string | null>(null);

  // Self-owner / Manager inline profile management form state
  const [draftOtherName, setDraftOtherName] = useState(member.otherName ?? '');
  const [draftBirthDate, setDraftBirthDate] = useState(member.birthDate ?? '');
  const [draftBirthPlace, setDraftBirthPlace] = useState(member.birthPlace ?? '');
  const [draftHometown, setDraftHometown] = useState(member.hometown ?? '');
  const [draftProvince, setDraftProvince] = useState(member.province ?? '');
  const [draftOccupation, setDraftOccupation] = useState(member.occupation ?? '');
  const [draftCareer, setDraftCareer] = useState(member.careerHistory ?? '');
  const [draftBio, setDraftBio] = useState(member.biography ?? '');
  const [draftPhotoUrl, setDraftPhotoUrl] = useState(member.photoUrl ?? '');
  const [draftCoverUrl, setDraftCoverUrl] = useState(member.familyCoverUrl ?? '');
  const [draftPhone, setDraftPhone] = useState(privatePii?.phone ?? '');
  const [draftEmail, setDraftEmail] = useState(privatePii?.email ?? '');
  const [draftCccd, setDraftCccd] = useState(privatePii?.cccd ?? '');
  const [draftAddress, setDraftAddress] = useState(privatePii?.detailedAddress ?? '');
  const [draftInternalNotes, setDraftInternalNotes] = useState(privatePii?.internalNotes ?? '');
  const [selfSaving, setSelfSaving] = useState(false);
  const [selfNotice, setSelfNotice] = useState<string | null>(null);
  const [confirmSoftDelete, setConfirmSoftDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Zalo share state
  const [zaloCopied, setZaloCopied] = useState(false);
  const [showZaloPreview, setShowZaloPreview] = useState(false);

  const isOwnVerifiedProfile = Boolean(myMemberId && myMemberId === member.id);
  const canSelfManage = isOwnVerifiedProfile || canEditDirectly;
  const allowPiiPanel = canViewPrivatePii ?? canSelfManage;

  useEffect(() => {
    setRevealPii(false);
    setZaloCopied(false);
    setShowZaloPreview(false);
    setShowQuickAttach(false);
    setAttachNotice(null);
    setSelfNotice(null);
    setConfirmSoftDelete(false);
    setShowInlineKinship(false);
    setRelNotice(null);
    setConfirmUnlinkKey(null);
    setShowLinkParentRole(null);
    setShowLinkSpouseBox(false);
    setShowLinkChildBox(false);
    setEditingMarriageId(null);
    setWallTab('about');
  }, [member.id]);

  useEffect(() => {
    setDraftOtherName(member.otherName ?? '');
    setDraftBirthDate(member.birthDate ?? '');
    setDraftBirthPlace(member.birthPlace ?? '');
    setDraftHometown(member.hometown ?? '');
    setDraftProvince(member.province ?? '');
    setDraftOccupation(member.occupation ?? '');
    setDraftCareer(member.careerHistory ?? '');
    setDraftBio(member.biography ?? '');
    setDraftPhotoUrl(member.photoUrl ?? '');
    setDraftCoverUrl(member.familyCoverUrl ?? '');
  }, [member]);

  useEffect(() => {
    setDraftPhone(privatePii?.phone ?? '');
    setDraftEmail(privatePii?.email ?? '');
    setDraftCccd(privatePii?.cccd ?? '');
    setDraftAddress(privatePii?.detailedAddress ?? '');
    setDraftInternalNotes(privatePii?.internalNotes ?? '');
  }, [privatePii]);

  const visualMedia = useMemo(
    () => memberMedia.filter((item) => !isDocumentMedia(item)),
    [memberMedia]
  );
  const documentMedia = useMemo(
    () => memberMedia.filter((item) => isDocumentMedia(item)),
    [memberMedia]
  );

  const lineage = lineageMap[member.id];
  const doiLabel = lineage?.doiLabel ?? `Đời ${member.generation}`;

  const ancestorChain = useMemo(
    () => getAncestorChain(member.id, members, 12),
    [member.id, members]
  );

  const father = getMemberById(members, member.fatherId);
  const mother = getMemberById(members, member.motherId);
  const marriageInfos = getMemberMarriages(member, members, marriages);
  const siblings = getSiblings(member, members);
  const children = getChildren(member.id, members);
  const relatedEvents = events.filter((e) => e.relatedMemberId === member.id);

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

  const meMember = useMemo(
    () => (myMemberId ? getMemberById(members, myMemberId) : undefined),
    [myMemberId, members]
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

  const quickKinshipWithMe = useMemo(() => {
    if (!meMember || meMember.id === member.id) return null;
    return analyzeKinshipV6(meMember.id, member.id, members, marriages);
  }, [meMember, member.id, members, marriages]);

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

  const originStatusLabel = useMemo(() => {
    if (!lineage) return null;
    if (lineage.isBloodDinhXuan) return 'Nội tộc (Huyết thống Đinh Xuân)';
    if (lineage.isInLawDinhXuan) return lineage.inLawLabel || 'Dâu / Rể dòng họ Đinh Xuân';
    if (lineage.isMaternalDinhXuan)
      return `Ngoại tộc (Hậu duệ Đời ${lineage.maternalDoi ?? member.generation} Ngoại)`;
    return 'Hồ sơ liên kết ngoài họ';
  }, [lineage, member.generation]);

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

  const handleToggleRevealPii = async () => {
    if (revealPii) {
      setRevealPii(false);
      return;
    }
    if (onLoadPrivatePii) {
      setLoadingPii(true);
      try {
        await onLoadPrivatePii(member.id);
      } finally {
        setLoadingPii(false);
      }
    }
    setRevealPii(true);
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

  const handleQuickAttachSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickAttachMedia || !attachTitle.trim() || !attachUrl.trim()) return;
    const normalized = normalizeMediaLinkInput(
      attachUrl.trim(),
      attachType,
      storageConfig?.r2PublicBaseUrl ?? ''
    );
    const cleanUrl = sanitizeImageOrMediaUrl(normalized.url, {
      allowDataImage: true,
      allowR2: true,
      allowLocalAsset: true,
    });
    if (!cleanUrl) {
      setAttachNotice('Đường dẫn tư liệu chưa hợp lệ (cần bắt đầu bằng https:// hoặc link Drive).');
      return;
    }
    setAttachSaving(true);
    setAttachNotice(null);
    try {
      const finalType: MediaType =
        attachType === 'document'
          ? 'document'
          : isVideoMedia({ url: cleanUrl, mediaType: normalized.mediaType })
            ? 'video'
            : 'image';
      const nextItem: MediaItem = {
        id: sanitizeId(
          `${finalType === 'document' ? 'DOC' : 'ANH'}_${Date.now().toString(36)}`
        ),
        memberId: member.id,
        url: cleanUrl,
        thumbUrl: normalized.thumbUrl || (finalType === 'image' ? cleanUrl : undefined),
        title: attachTitle.trim(),
        photoType: finalType === 'document' ? 'TuLieu' : 'CaNhan',
        mediaType: finalType,
        docCategory: finalType === 'document' ? attachDocCategory : undefined,
        fileFormat:
          finalType === 'document' ? detectDocumentFormat(cleanUrl) : undefined,
        source: normalized.source || detectMediaSource(cleanUrl, finalType),
        yearTaken: attachYear ? Number(attachYear) : undefined,
        order: memberMedia.length + 1,
        taggedMemberIds: [member.id],
        visibility: attachVisibility,
      };
      await onQuickAttachMedia(nextItem);
      setAttachTitle('');
      setAttachUrl('');
      setAttachYear('');
      setShowQuickAttach(false);
      setAttachNotice(`Đã đính kèm "${nextItem.title}" vào trang hồ sơ.`);
    } finally {
      setAttachSaving(false);
    }
  };

  const handlePhotoSelectedFromPicker = async (url: string, alsoAddToGallery?: boolean) => {
    if (photoPickerState.mode === 'draft') {
      if (photoPickerState.target === 'avatar') {
        setDraftPhotoUrl(url);
      } else {
        setDraftCoverUrl(url);
      }
      setSelfNotice(
        `Đã chọn ${photoPickerState.target === 'avatar' ? 'ảnh đại diện' : 'ảnh bìa'} mới — nhấn "Lưu thay đổi hồ sơ" để xác nhận.`
      );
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

  const handleSelfSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSelfUpdateProfile) return;
    const normPhoto = draftPhotoUrl.trim()
      ? normalizeMediaLinkInput(draftPhotoUrl.trim(), 'image', storageConfig?.r2PublicBaseUrl ?? '').url
      : '';
    const normCover = draftCoverUrl.trim()
      ? normalizeMediaLinkInput(draftCoverUrl.trim(), 'image', storageConfig?.r2PublicBaseUrl ?? '').url
      : '';
    const cleanPhoto = normPhoto
      ? sanitizeImageOrMediaUrl(normPhoto, { allowDataImage: true, allowR2: true, allowLocalAsset: true })
      : '';
    const cleanCover = normCover
      ? sanitizeImageOrMediaUrl(normCover, { allowDataImage: true, allowR2: true, allowLocalAsset: true })
      : '';
    if (draftPhotoUrl.trim() && !cleanPhoto) {
      setSelfNotice('URL ảnh đại diện chưa hợp lệ (dùng https://, link Drive hoặc tải từ máy).');
      return;
    }
    if (draftCoverUrl.trim() && !cleanCover) {
      setSelfNotice('URL ảnh bìa chưa hợp lệ (dùng https://, link Drive hoặc tải từ máy).');
      return;
    }
    setSelfSaving(true);
    setSelfNotice(null);
    try {
      const updatedMember: Member = {
        ...member,
        otherName: draftOtherName.trim() || undefined,
        birthDate: draftBirthDate.trim() || undefined,
        birthPlace: draftBirthPlace.trim() || undefined,
        hometown: draftHometown.trim() || undefined,
        province: draftProvince.trim() || undefined,
        occupation: draftOccupation.trim() || undefined,
        careerHistory: draftCareer.trim() || undefined,
        biography: draftBio.trim() || undefined,
        photoUrl: cleanPhoto || undefined,
        familyCoverUrl: cleanCover || undefined,
      };
      const updatedPii: MemberPrivatePii = {
        memberId: member.id,
        phone: draftPhone.trim() || undefined,
        email: draftEmail.trim() || undefined,
        cccd: draftCccd.trim() || undefined,
        detailedAddress: draftAddress.trim() || undefined,
        internalNotes: draftInternalNotes.trim() || undefined,
      };
      await onSelfUpdateProfile(updatedMember, updatedPii);
      setSelfNotice('Đã lưu cập nhật hồ sơ thành công.');
    } catch {
      setSelfNotice('Không thể lưu hồ sơ lúc này. Kiểm tra kết nối và quyền tài khoản.');
    } finally {
      setSelfSaving(false);
    }
  };

  const handleConfirmSoftDelete = async () => {
    if (!onDeleteMember || !canEditDirectly) return;
    setDeleting(true);
    try {
      await onDeleteMember(member.id);
    } finally {
      setDeleting(false);
      setConfirmSoftDelete(false);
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

  const renderRelativeLink = (
    rel: Member,
    relationLabel: string,
    keySuffix = '',
    extraNote?: string
  ) => {
    const relDoi = lineageMap[rel.id]?.doiLabel ?? `Đời ${rel.generation}`;
    return (
      <button
        key={`${rel.id}${keySuffix}`}
        type="button"
        onClick={() => onSelectProfile(rel.id)}
        className="w-full flex items-center gap-3 p-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] hover:bg-white hover:border-emerald-900/40 text-left transition-colors cursor-pointer"
      >
        <MemberAvatar member={rel} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-stone-900 truncate">{rel.fullName}</p>
          <p className="text-xs text-stone-500 tabular-nums truncate">
            {relationLabel} · {relDoi}
            {rel.birthYear ? ` · ${rel.birthYear}` : ''}
          </p>
          {extraNote && <p className="text-[11px] text-amber-900/90 mt-0.5 truncate">{extraNote}</p>}
        </div>
      </button>
    );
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

  return (
    <div className="space-y-5" data-testid="profile-wall-view">
      {/* Archival Print-Only Header */}
      <div className="print-only border-b-2 border-stone-900 pb-3 mb-4">
        <p className="text-[10pt] uppercase tracking-widest text-stone-600">
          ĐINH XUÂN TỘC PHẢ · BẢN TRÍCH LỤC LÝ LỊCH THÀNH VIÊN
        </p>
        <p className="font-serif text-2xl font-bold text-stone-950 mt-0.5">
          {member.fullName} ({doiLabel} · {member.branch})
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
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/[0.07] border border-emerald-900/20 text-xs font-semibold text-emerald-950">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
            <span>Trang Hồ sơ chính chủ của bạn</span>
          </span>
        )}
      </div>

      {/* FACEBOOK-WALL HERO HEADER: Cover Photo + Overlapping Circular Avatar + Identity + Bottom-Right Compact Icon Bar */}
      <section className="bg-white border border-[#E6E1D6] rounded-2xl overflow-hidden shadow-xs">
        {/* Cover Banner */}
        <div className="relative h-44 sm:h-60 w-full bg-emerald-950 overflow-hidden">
          <img
            src={coverImage}
            alt={`Ảnh bìa hồ sơ ${member.fullName}`}
            className="w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/70 via-stone-950/20 to-transparent" />
          <div className="absolute top-3 left-4 flex flex-wrap items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-md bg-stone-950/60 backdrop-blur-xs text-[11px] font-mono text-white">
              {member.id} · {doiLabel} · {member.branch}
            </span>
            {longevityInfo && (
              <span
                data-testid="profile-longevity-badge"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/95 text-stone-950 text-[11px] font-bold"
              >
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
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
              title="Đổi ảnh bìa (tải từ máy, kho ảnh hoặc link Drive)"
              className="no-print absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/92 hover:bg-white text-stone-900 text-xs font-semibold shadow-xs cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
              <span>Đổi ảnh bìa</span>
            </button>
          )}
        </div>

        {/* Overlapping Avatar + Identity & Docked Bottom-Right Compact Icon Actions */}
        <div className="px-5 sm:px-7 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-3.5 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
              {/* Avatar with direct Camera trigger */}
              <div className="relative -mt-16 sm:-mt-20 w-24 h-24 sm:w-28 sm:h-28 shrink-0">
                <div className="w-full h-full rounded-full ring-4 ring-white bg-white shadow-md overflow-hidden flex items-center justify-center">
                  <MemberAvatar member={member} size="lg" />
                </div>
                {canSelfManage && (
                  <button
                    type="button"
                    data-testid="profile-change-avatar-btn"
                    onClick={() =>
                      setPhotoPickerState({ open: true, target: 'avatar', mode: 'instant' })
                    }
                    title="Đổi ảnh đại diện (tải từ máy, kho ảnh hoặc link Drive)"
                    aria-label="Đổi ảnh đại diện"
                    className="no-print absolute bottom-0.5 right-0.5 w-8 h-8 rounded-full bg-white border border-[#D8D1C4] text-emerald-900 hover:bg-emerald-900 hover:text-white shadow-sm flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="pt-0.5 space-y-1 min-w-0">
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-950 leading-tight">
                  {member.fullName}
                </h1>
                {member.otherName && (
                  <p className="text-xs sm:text-sm text-amber-900 font-medium">
                    Tên húy / Tự: {member.otherName}
                  </p>
                )}
                <p className="text-xs sm:text-sm text-stone-600 tabular-nums">
                  {member.gender === 'male' ? 'Nam' : 'Nữ'} · {ageOrSpan}
                  {member.province ? ` · ${member.province}` : ''}
                  {typeof viewCount === 'number' && viewCount > 0 ? ` · ${viewCount} lượt xem` : ''}
                </p>
              </div>
            </div>

            {/* Sleek Bottom-Right Compact Icon Action Bar (Balanced 36x36 circular buttons) */}
            <div
              data-testid="profile-action-icons"
              className="flex items-center justify-end gap-1.5 self-end shrink-0 no-print"
            >
              <button
                type="button"
                onClick={() => onOpenTree(member.id)}
                title="Xem trong Cây gia phả"
                aria-label="Xem trong Cây gia phả"
                data-testid="profile-icon-tree"
                className="w-9 h-9 rounded-full bg-emerald-900 text-white hover:bg-emerald-800 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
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
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  showInlineKinship
                    ? 'bg-emerald-950 border-emerald-950 text-amber-300'
                    : 'bg-[#FAF8F4] border-[#D8D1C4] text-stone-700 hover:bg-white hover:border-emerald-900/50 hover:text-emerald-950'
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
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  zaloCopied
                    ? 'bg-emerald-50 border-emerald-800 text-emerald-900'
                    : 'bg-[#FAF8F4] border-[#D8D1C4] text-stone-700 hover:bg-white hover:border-emerald-900/50 hover:text-emerald-950'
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
                title="In trích lục Lý lịch"
                aria-label="In trích lục Lý lịch"
                data-testid="profile-icon-print"
                className="w-9 h-9 rounded-full border border-[#D8D1C4] bg-[#FAF8F4] text-stone-700 hover:bg-white hover:border-emerald-900/50 hover:text-emerald-950 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
              </button>
              {canEditDirectly && (
                <button
                  type="button"
                  onClick={() => onEditMember(member)}
                  title="Sửa đầy đủ hồ sơ (Quản lý / Admin)"
                  aria-label="Sửa đầy đủ hồ sơ"
                  data-testid="profile-icon-edit"
                  className="w-9 h-9 rounded-full border border-emerald-900/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-900 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* 2-Axis Tags + Origin Strip */}
          {(originStatusLabel || displayTags.length > 0) && (
            <div className="mt-3 pt-3 border-t border-[#F0EDE6] flex flex-wrap items-center gap-2">
              {originStatusLabel && (
                <span className="text-xs font-medium text-emerald-900 bg-emerald-950/[0.05] px-2.5 py-0.5 rounded-md">
                  {originStatusLabel}
                </span>
              )}
              {displayTags.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-[#E6E1D6] bg-[#FAF8F4] text-xs font-medium text-stone-800"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: tag.color || '#065f46' }}
                    aria-hidden="true"
                  />
                  <span>{tag.name}</span>
                  {tag.viaSpouse && (
                    <span className="text-[10px] text-stone-500 font-normal">(qua hôn phối)</span>
                  )}
                </span>
              ))}
            </div>
          )}

          {/* Horizontal Facebook-Wall Tabs */}
          <div
            role="tablist"
            aria-label="Các mục trên tường hồ sơ"
            className="no-print mt-4 -mb-4 border-t border-[#EFECE4] flex items-center gap-1 overflow-x-auto"
          >
            {(
              [
                { id: 'about' as ProfileWallTab, label: 'Giới thiệu', icon: FileText },
                {
                  id: 'family' as ProfileWallTab,
                  label: `Gia đình (${(father ? 1 : 0) + (mother ? 1 : 0) + marriageInfos.length + children.length + siblings.length})`,
                  icon: Users,
                },
                {
                  id: 'timeline' as ProfileWallTab,
                  label: `Dòng thời gian (${personalTimeline.length})`,
                  icon: Clock,
                },
                {
                  id: 'media' as ProfileWallTab,
                  label: `Ảnh & Tư liệu (${memberMedia.length})`,
                  icon: ImageIcon,
                },
                {
                  id: 'manage' as ProfileWallTab,
                  label: canSelfManage ? 'Quản lý hồ sơ' : 'Xác thực & Chỉnh sửa',
                  icon: Edit3,
                },
              ]
            ).map((t) => {
              const Icon = t.icon;
              const active = wallTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`profile-tab-${t.id}`}
                  onClick={() => setWallTab(t.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3.5 py-3 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-emerald-950 font-semibold' : 'text-stone-500 hover:text-stone-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t.label}</span>
                  {active && (
                    <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-emerald-900" />
                  )}
                </button>
              );
            })}
          </div>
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
                ? 'Đã sao chép bản tóm tắt hồ sơ (không gồm thông tin cá nhân nhạy cảm) — sẵn sàng dán vào Zalo.'
                : 'Bản tóm tắt hồ sơ gửi Zalo:'}
            </span>
            <button
              type="button"
              onClick={() => setShowZaloPreview((s) => !s)}
              className="text-emerald-900 font-semibold hover:underline cursor-pointer"
            >
              {showZaloPreview ? 'Ẩn nội dung' : 'Xem nội dung đã chép'}
            </button>
          </div>
          {showZaloPreview && (
            <pre className="text-xs font-sans whitespace-pre-wrap text-stone-700 bg-[#FAF8F4] border border-[#E6E1D6] rounded-lg p-3 leading-relaxed">
              {zaloSummary}
            </pre>
          )}
        </div>
      )}

      {/* Direct Ancestor Lineage Trail */}
      {ancestorChain.length >= 2 && (
        <nav
          aria-label="Tuyến huyết thống trực hệ"
          className="bg-white border border-[#E6E1D6] rounded-xl px-4 py-3 flex flex-wrap items-center gap-1.5 text-xs"
        >
          <span className="font-semibold text-stone-500 mr-1">Tuyến huyết thống:</span>
          {ancestorChain.map((anc, idx) => {
            const isCurrent = anc.id === member.id;
            const ancDoi = lineageMap[anc.id]?.doiLabel ?? `Đời ${anc.generation}`;
            return (
              <React.Fragment key={anc.id}>
                {idx > 0 && (
                  <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                )}
                {isCurrent ? (
                  <span className="font-semibold text-emerald-950">
                    {anc.fullName} ({ancDoi})
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectProfile(anc.id)}
                    className="text-stone-700 hover:text-emerald-900 hover:underline cursor-pointer"
                  >
                    {anc.fullName} <span className="text-stone-400">({ancDoi})</span>
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      )}

      {/* Smart Auto-Kinship Drawer (triggered by the Xưng hô icon button, GAS-style auto analysis) */}
      {showInlineKinship && (
        <section
          aria-label="Phân tích xưng hô với hồ sơ đang xem"
          data-testid="profile-inline-kinship"
          className="bg-emerald-950 text-white rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm no-print"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                Phân tích quan hệ &amp; xưng hô tự động (Bản GAS)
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

          {/* Auto-analyzed result */}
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
                {(activeInlineKinship.summary || activeInlineKinship.stepSummary) && (
                  <p className="text-xs text-emerald-100/90 leading-relaxed">
                    {activeInlineKinship.summary}
                    {activeInlineKinship.stepSummary
                      ? ` (${activeInlineKinship.stepSummary})`
                      : ''}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-200 bg-white/10 rounded-xl px-3.5 py-2.5">
                Chưa tìm thấy lộ trình liên kết huyết thống hoặc hôn nhân trực tiếp giữa{' '}
                <strong>{effectiveKinshipViewer.fullName}</strong> và{' '}
                <strong>{member.fullName}</strong> trong dữ liệu hiện tại.
              </p>
            )
          ) : (
            <p className="text-xs text-emerald-100/90 bg-white/10 rounded-xl px-3.5 py-2.5">
              {isOwnVerifiedProfile
                ? 'Đây là hồ sơ chính chủ của bạn. Chọn một thành viên khác bên dưới để xem cách xưng hô với bạn.'
                : 'Tài khoản của bạn chưa gắn hồ sơ chính chủ trong dòng họ. Hãy chọn nhanh hồ sơ của bạn bên dưới để phân tích xưng hô ngay:'}
            </p>
          )}

          {/* Switcher + Full Comparator Link */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <label htmlFor="inline-kinship-viewer" className="text-xs text-emerald-200 whitespace-nowrap">
                So sánh với:
              </label>
              <select
                id="inline-kinship-viewer"
                value={effectiveKinshipViewerId}
                onChange={(e) => setManualKinshipViewerId(e.target.value)}
                className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-white text-stone-900 text-xs font-medium focus:outline-none"
              >
                <option value="">-- Chọn thành viên làm góc nhìn của bạn --</option>
                {sortedActiveMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} (Đời {m.generation} · {m.branch})
                    {m.id === myMemberId ? ' ★ Chính chủ' : ''}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => onOpenKinshipWith(member.id)}
              className="px-3 py-2 rounded-lg bg-amber-400 text-stone-950 hover:bg-amber-300 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Mở bảng so sánh chi tiết →
            </button>
          </div>
        </section>
      )}

      {/* Instant Kinship Banner (auto-shown for verified users when inline drawer is closed) */}
      {!showInlineKinship && quickKinshipWithMe && quickKinshipWithMe.connected && meMember && (
        <section
          aria-label="Xưng hô nhanh với bạn"
          data-testid="quick-kinship-banner"
          className="bg-emerald-950 text-white rounded-xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="text-[11px] text-emerald-200 font-medium">
              Xưng hô với bạn ({meMember.fullName})
            </p>
            <p className="text-sm sm:text-base font-medium">
              Bạn gọi <strong className="text-amber-300">{member.fullName}</strong> là{' '}
              <strong className="underline decoration-amber-300/70 underline-offset-4">
                {quickKinshipWithMe.aCallsB}
              </strong>
              {' · '}
              Người này gọi bạn là{' '}
              <strong className="underline decoration-emerald-300/70 underline-offset-4">
                {quickKinshipWithMe.bCallsA}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowInlineKinship(true)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
          >
            Xem lộ trình quan hệ →
          </button>
        </section>
      )}

      {/* TAB 1: GIỚI THIỆU (2-Column Facebook Intro Left + Feed/Bio Right) */}
      {wallTab === 'about' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sticky Intro Card */}
          <aside className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-4">
              <h2 className="font-serif text-lg font-semibold text-stone-900">Tóm tắt tiểu sử</h2>
              <ul className="space-y-2.5 text-sm text-stone-700">
                <li className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-emerald-900 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-stone-900">{doiLabel}</strong> · {member.branch}
                    {member.birthOrder ? ` · Con thứ ${member.birthOrder}` : ''}
                  </span>
                </li>
                {member.occupation && (
                  <li className="flex items-start gap-2.5">
                    <Briefcase className="w-4 h-4 text-emerald-900 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{member.occupation}</span>
                  </li>
                )}
                {(member.province || member.hometown) && (
                  <li className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-emerald-900 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {[
                        member.province ? `Cư trú: ${member.province}` : null,
                        member.hometown ? `Quê quán: ${member.hometown}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </li>
                )}
                {!member.isLiving && member.lunarMemorialDate && (
                  <li className="flex items-start gap-2.5">
                    <Calendar className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="font-medium text-amber-900">
                      Ngày giỗ Âm lịch: {member.lunarMemorialDate}
                      {member.isLunarLeapDeath ? ' (Tháng nhuận)' : ''}
                    </span>
                  </li>
                )}
              </ul>

              {visualMedia.length > 0 && (
                <div className="pt-3 border-t border-[#EFECE4] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-600">Ảnh nổi bật</span>
                    <button
                      type="button"
                      onClick={() => setWallTab('media')}
                      className="text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
                    >
                      Xem tất cả ({memberMedia.length})
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {visualMedia.slice(0, 6).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setWallTab('media')}
                        className="aspect-square rounded-lg overflow-hidden bg-stone-100 border border-[#E6E1D6] cursor-pointer"
                      >
                        <img
                          src={getMediaThumbnailUrl(item) ?? undefined}
                          alt={item.title}
                          className="w-full h-full object-cover hover:scale-105 transition-transform"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Compact Immediate Family Preview */}
            <div className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-stone-900">Người thân trực hệ</h2>
                <button
                  type="button"
                  onClick={() => setWallTab('family')}
                  className="text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
                >
                  Xem đầy đủ →
                </button>
              </div>
              <div className="space-y-2">
                {father &&
                  renderRelativeLink(
                    father,
                    formatParentRelationLabel('father', member.fatherRelation),
                    '-intro-f'
                  )}
                {mother &&
                  renderRelativeLink(
                    mother,
                    formatParentRelationLabel('mother', member.motherRelation),
                    '-intro-m'
                  )}
                {marriageInfos.slice(0, 2).map(({ marriage, spouse }) =>
                  renderRelativeLink(
                    spouse,
                    `${spouse.gender === 'male' ? 'Chồng' : 'Vợ'} · ${formatMarriageStatusLabel(marriage.status)}`,
                    `-intro-${marriage.id}`
                  )
                )}
                {!father && !mother && marriageInfos.length === 0 && (
                  <p className="text-xs text-stone-500">
                    Chưa có liên kết cha mẹ hoặc hôn phối (hoặc Thủy tổ đời gốc).
                  </p>
                )}
              </div>
            </div>
          </aside>

          {/* Right Main Dossier Feed */}
          <section className="lg:col-span-7 bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-6">
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-900 mb-3">
                Thông tin gia phả chi tiết
              </h2>
              <dl className="divide-y divide-[#EFECE4] text-sm">
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="text-stone-500">Đời thứ &amp; Thứ bậc</dt>
                  <dd className="sm:col-span-2 font-medium text-stone-900 tabular-nums">
                    {doiLabel}
                    {member.generationOverride ? ` (Ghi đè: Đời ${member.generationOverride})` : ''}
                    {member.birthOrder ? ` · Con thứ ${member.birthOrder}` : ''} · {member.branch}
                  </dd>
                </div>
                {member.surnameOverride && (
                  <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <dt className="text-stone-500">Dòng họ gốc (ghi đè)</dt>
                    <dd className="sm:col-span-2 text-stone-900">{member.surnameOverride}</dd>
                  </div>
                )}
                {member.birthDate && (
                  <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <dt className="text-stone-500">Ngày sinh đầy đủ</dt>
                    <dd className="sm:col-span-2 text-stone-900 tabular-nums">{member.birthDate}</dd>
                  </div>
                )}
                {(member.hometown || member.birthPlace) && (
                  <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <dt className="text-stone-500">Quê quán / Nơi sinh</dt>
                    <dd className="sm:col-span-2 text-stone-900">
                      {[
                        member.hometown ? `Quê quán: ${member.hometown}` : null,
                        member.birthPlace && member.birthPlace !== member.hometown
                          ? `Nơi sinh: ${member.birthPlace}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </dd>
                  </div>
                )}
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="text-stone-500">Tỉnh / Thành phố cư trú</dt>
                  <dd className="sm:col-span-2 text-stone-900">
                    {member.province || 'Chưa cập nhật'}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="text-stone-500">Công việc / Vai trò</dt>
                  <dd className="sm:col-span-2 text-stone-900">
                    {member.occupation || 'Chưa cập nhật'}
                  </dd>
                </div>
                {!member.isLiving && (
                  <>
                    <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                      <dt className="text-stone-500">Ngày giỗ Âm lịch</dt>
                      <dd className="sm:col-span-2 font-medium text-amber-900 tabular-nums space-y-1">
                        <div>
                          {member.lunarMemorialDate || 'Chưa ghi nhận'}
                          {member.isLunarLeapDeath ? ' (Tháng nhuận âm lịch)' : ''}
                        </div>
                        {member.deathDateSolar && (
                          <div className="text-xs font-normal text-stone-600">
                            Ngày mất Dương lịch: {member.deathDateSolar}
                          </div>
                        )}
                        {member.isClanMemorial && (
                          <div className="text-xs font-medium text-emerald-900">
                            Tổ chức Giỗ chung toàn dòng họ
                          </div>
                        )}
                      </dd>
                    </div>
                    <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                      <dt className="text-stone-500">Nơi an táng</dt>
                      <dd className="sm:col-span-2 text-stone-900 space-y-1.5">
                        {burialInfo.raw ? (
                          <>
                            <div className="flex flex-wrap items-center gap-2">
                              <span>{burialInfo.placeName}</span>
                              {burialInfo.hasDirectPin && (
                                <span className="text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-900/20 rounded px-1.5 py-0.5">
                                  Đã gắn GPS
                                </span>
                              )}
                            </div>
                            {burialInfo.mapsUrl && (
                              <a
                                href={burialInfo.mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-900 hover:underline"
                              >
                                <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Chỉ đường Google Maps</span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            )}
                          </>
                        ) : (
                          <span className="text-stone-500">Chưa cập nhật</span>
                        )}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            </div>

            {member.careerHistory && (
              <div className="pt-4 border-t border-[#EFECE4] space-y-2">
                <h2 className="font-serif text-xl font-semibold text-stone-900">
                  Quá trình công tác
                </h2>
                <p className="text-sm sm:text-base text-stone-700 leading-relaxed whitespace-pre-line max-w-prose">
                  {member.careerHistory}
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-[#EFECE4] space-y-2">
              <h2 className="font-serif text-xl font-semibold text-stone-900">
                Tiểu sử &amp; Ghi chép dòng họ
              </h2>
              <p className="text-sm sm:text-base text-stone-700 leading-relaxed whitespace-pre-line max-w-prose">
                {member.biography ||
                  'Chưa có ghi chép tiểu sử chi tiết cho thành viên này. Con cháu có thể gửi đề xuất bổ sung thông tin cho Ban liên lạc dòng họ.'}
              </p>
            </div>

            {/* Protected PII Box */}
            {allowPiiPanel && (
              <div className="pt-4 border-t border-[#EFECE4]">
                <div className="rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                      <Lock className="w-4 h-4 text-amber-900" aria-hidden="true" />
                      <span>
                        {canEditDirectly
                          ? 'Vùng dữ liệu cá nhân bảo mật (Quản lý / Quản trị)'
                          : 'Thông tin liên hệ bảo mật của bạn (Chính chủ xác thực)'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleRevealPii}
                      disabled={loadingPii}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                    >
                      {revealPii ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Ẩn thông tin</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{loadingPii ? 'Đang tải...' : 'Mở xem bảo mật'}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {revealPii && (
                    <dl className="divide-y divide-[#E6E1D6] text-xs pt-1">
                      <div className="py-2 grid grid-cols-3 gap-2">
                        <dt className="text-stone-500">Số điện thoại</dt>
                        <dd className="col-span-2 font-mono text-stone-900">
                          {privatePii?.phone ? (
                            <a
                              href={`tel:${privatePii.phone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-1.5 text-emerald-900 hover:underline"
                            >
                              <Phone className="w-3 h-3" aria-hidden="true" />
                              <span>{privatePii.phone}</span>
                            </a>
                          ) : (
                            'Chưa lưu'
                          )}
                        </dd>
                      </div>
                      <div className="py-2 grid grid-cols-3 gap-2">
                        <dt className="text-stone-500">Gmail / Email</dt>
                        <dd className="col-span-2 font-mono text-stone-900">
                          {privatePii?.email ? (
                            <a
                              href={`mailto:${privatePii.email}`}
                              className="inline-flex items-center gap-1.5 text-emerald-900 hover:underline break-all"
                            >
                              <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{privatePii.email}</span>
                            </a>
                          ) : (
                            'Chưa lưu'
                          )}
                        </dd>
                      </div>
                      <div className="py-2 grid grid-cols-3 gap-2">
                        <dt className="text-stone-500">Số CCCD</dt>
                        <dd className="col-span-2 font-mono text-stone-900">
                          {privatePii?.cccd || 'Chưa lưu'}
                        </dd>
                      </div>
                      <div className="py-2 grid grid-cols-3 gap-2">
                        <dt className="text-stone-500">Địa chỉ chi tiết</dt>
                        <dd className="col-span-2 text-stone-900">
                          {privatePii?.detailedAddress || 'Chưa lưu'}
                        </dd>
                      </div>
                      <div className="py-2 grid grid-cols-3 gap-2">
                        <dt className="text-stone-500">Ghi chú nội bộ</dt>
                        <dd className="col-span-2 text-stone-900">
                          {privatePii?.internalNotes || 'Không có'}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
              </div>
            )}

            {/* Suggestion Box */}
            <div className="pt-4 border-t border-[#EFECE4] space-y-3 no-print">
              {suggestDone && (
                <p role="status" className="text-sm font-medium text-emerald-900">
                  Đã ghi nhận đề xuất chỉnh sửa hồ sơ cho Ban quản trị dòng họ.
                </p>
              )}
              {!showSuggestBox ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowSuggestBox(true);
                    setSuggestDone(false);
                  }}
                  className="inline-flex items-center gap-2 text-sm font-medium text-emerald-900 hover:underline cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                  <span>Đề xuất bổ sung hoặc hiệu đính thông tin hồ sơ này</span>
                </button>
              ) : (
                <form onSubmit={handleSubmitSuggestion} className="space-y-3">
                  <label htmlFor="suggest-note" className="block text-sm font-medium text-stone-800">
                    Nội dung đề xuất cập nhật cho {member.fullName}
                  </label>
                  <textarea
                    id="suggest-note"
                    rows={3}
                    value={suggestNote}
                    onChange={(e) => setSuggestNote(e.target.value)}
                    placeholder="Ví dụ: Cập nhật năm sinh, nghề nghiệp, nơi ở hiện tại hoặc thông tin ngày giỗ..."
                    className="w-full rounded-lg border border-[#D8D1C4] p-3 text-sm text-stone-900 focus:outline-none focus:border-emerald-800"
                  />
                  {suggestError && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {suggestError}
                    </p>
                  )}
                  <div className="flex items-center gap-2.5">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Đang gửi...' : 'Gửi đề xuất'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSuggestBox(false);
                        setSuggestError(null);
                      }}
                      className="px-4 py-2 rounded-lg border border-[#D8D1C4] text-sm font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: GIA ĐÌNH (Full GAS-Parity Relationship Link / Create / Edit / Unlink Workbench) */}
      {wallTab === 'family' && (
        <div className="space-y-4">
          {relNotice && (
            <p
              role="status"
              className={`text-xs font-medium rounded-xl px-4 py-2.5 border ${
                relNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-900/20 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {relNotice.text}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* 1. BẬC SINH THÀNH (CHA / MẸ) */}
            <section className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-lg font-semibold text-stone-900">Bậc sinh thành</h2>
                {canEditDirectly && (
                  <div className="flex flex-wrap items-center gap-1.5 no-print">
                    {!father && onLinkParentChild && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowLinkParentRole((r) => (r === 'father' ? null : 'father'));
                          setPickParentId('');
                          setPickParentRelType('ruot');
                          setRelNotice(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-800 hover:bg-white cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                        <span>Gắn Cha</span>
                      </button>
                    )}
                    {!father && onCreateRelative && (
                      <button
                        type="button"
                        onClick={() => onCreateRelative(member, 'father')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-900 text-white text-[11px] font-medium hover:bg-emerald-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Tạo Cha</span>
                      </button>
                    )}
                    {!mother && onLinkParentChild && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowLinkParentRole((r) => (r === 'mother' ? null : 'mother'));
                          setPickParentId('');
                          setPickParentRelType('ruot');
                          setRelNotice(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-800 hover:bg-white cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                        <span>Gắn Mẹ</span>
                      </button>
                    )}
                    {!mother && onCreateRelative && (
                      <button
                        type="button"
                        onClick={() => onCreateRelative(member, 'mother')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-900 text-white text-[11px] font-medium hover:bg-emerald-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Tạo Mẹ</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Inline Link Existing Father / Mother Form */}
              {canEditDirectly && showLinkParentRole && onLinkParentChild && (
                <div className="rounded-xl border border-emerald-900/20 bg-emerald-950/[0.03] p-3 space-y-2.5 no-print">
                  <p className="text-xs font-semibold text-emerald-950">
                    Liên kết {showLinkParentRole === 'father' ? 'Cha' : 'Mẹ'} đã có trong gia phả
                  </p>
                  <select
                    value={pickParentId}
                    onChange={(e) => setPickParentId(e.target.value)}
                    className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  >
                    <option value="">
                      -- Chọn {showLinkParentRole === 'father' ? 'Cha (Nam)' : 'Mẹ (Nữ)'} --
                    </option>
                    {sortedActiveMembers
                      .filter((m) =>
                        showLinkParentRole === 'father' ? m.gender === 'male' : m.gender === 'female'
                      )
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} (Đời {m.generation} · {m.branch}
                          {m.birthYear ? ` · ${m.birthYear}` : ''})
                        </option>
                      ))}
                  </select>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pickParentRelType}
                      onChange={(e) => setPickParentRelType(e.target.value as ParentRelationType)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-800"
                    >
                      <option value="ruot">Ruột</option>
                      <option value="nuoi">Nuôi</option>
                      <option value="ke">Kế / Dượng / Dì</option>
                    </select>
                    <button
                      type="button"
                      disabled={!pickParentId || relBusy}
                      onClick={async () => {
                        if (!pickParentId || !showLinkParentRole) return;
                        setRelBusy(true);
                        try {
                          const res = await onLinkParentChild(
                            pickParentId,
                            member.id,
                            showLinkParentRole,
                            pickParentRelType
                          );
                          setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                          if (res.ok) {
                            setShowLinkParentRole(null);
                            setPickParentId('');
                          }
                        } finally {
                          setRelBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      {relBusy ? 'Đang lưu...' : 'Xác nhận liên kết'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLinkParentRole(null)}
                      className="px-2.5 py-1.5 text-xs text-stone-600 hover:underline cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              {father || mother ? (
                <div className="space-y-2">
                  {father && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          {renderRelativeLink(
                            father,
                            formatParentRelationLabel('father', member.fatherRelation),
                            '-f'
                          )}
                        </div>
                        {canEditDirectly && onUnlinkParentChild && (
                          <button
                            type="button"
                            title="Gỡ liên kết Cha (không xóa hồ sơ)"
                            aria-label="Gỡ liên kết Cha"
                            onClick={() =>
                              setConfirmUnlinkKey((k) => (k === 'father' ? null : 'father'))
                            }
                            className="no-print w-9 h-9 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {confirmUnlinkKey === 'father' && onUnlinkParentChild && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs no-print">
                          <span className="text-rose-900">Gỡ liên kết Cha ({father.fullName})?</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={relBusy}
                              onClick={async () => {
                                setRelBusy(true);
                                try {
                                  const res = await onUnlinkParentChild(member.id, 'father');
                                  setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                                  setConfirmUnlinkKey(null);
                                } finally {
                                  setRelBusy(false);
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold hover:bg-rose-800 cursor-pointer"
                            >
                              Xác nhận
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUnlinkKey(null)}
                              className="px-2 py-1 text-stone-600 hover:underline cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {mother && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          {renderRelativeLink(
                            mother,
                            formatParentRelationLabel('mother', member.motherRelation),
                            '-m'
                          )}
                        </div>
                        {canEditDirectly && onUnlinkParentChild && (
                          <button
                            type="button"
                            title="Gỡ liên kết Mẹ (không xóa hồ sơ)"
                            aria-label="Gỡ liên kết Mẹ"
                            onClick={() =>
                              setConfirmUnlinkKey((k) => (k === 'mother' ? null : 'mother'))
                            }
                            className="no-print w-9 h-9 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {confirmUnlinkKey === 'mother' && onUnlinkParentChild && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs no-print">
                          <span className="text-rose-900">Gỡ liên kết Mẹ ({mother.fullName})?</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={relBusy}
                              onClick={async () => {
                                setRelBusy(true);
                                try {
                                  const res = await onUnlinkParentChild(member.id, 'mother');
                                  setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                                  setConfirmUnlinkKey(null);
                                } finally {
                                  setRelBusy(false);
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold hover:bg-rose-800 cursor-pointer"
                            >
                              Xác nhận
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUnlinkKey(null)}
                              className="px-2 py-1 text-stone-600 hover:underline cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-stone-500">
                  Chưa liên kết thông tin cha mẹ (hoặc Thủy tổ đời 1).
                </p>
              )}
            </section>

            {/* 2. HÔN NHÂN & PHỐI NGẪU */}
            <section className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-lg font-semibold text-stone-900">
                  Hôn nhân &amp; Phối ngẫu ({marriageInfos.length})
                </h2>
                {canEditDirectly && (
                  <div className="flex flex-wrap items-center gap-1.5 no-print">
                    {onLinkSpouse && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowLinkSpouseBox((prev) => !prev);
                          setPickSpouseId('');
                          setPickSpouseStatus('married');
                          setPickSpouseYear('');
                          setRelNotice(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-800 hover:bg-white cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                        <span>Gắn sẵn có</span>
                      </button>
                    )}
                    {onCreateRelative && (
                      <button
                        type="button"
                        onClick={() => onCreateRelative(member, 'spouse')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-900 text-white text-[11px] font-medium hover:bg-emerald-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Tạo Vợ/Chồng</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Inline Link Existing Spouse Form */}
              {canEditDirectly && showLinkSpouseBox && onLinkSpouse && (
                <div className="rounded-xl border border-emerald-900/20 bg-emerald-950/[0.03] p-3 space-y-2.5 no-print">
                  <p className="text-xs font-semibold text-emerald-950">
                    Liên kết Vợ / Chồng đã có trong gia phả
                  </p>
                  <select
                    value={pickSpouseId}
                    onChange={(e) => setPickSpouseId(e.target.value)}
                    className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  >
                    <option value="">-- Chọn phối ngẫu --</option>
                    {sortedActiveMembers
                      .filter((m) => !marriageInfos.some((mi) => mi.spouse.id === m.id))
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} ({m.gender === 'male' ? 'Nam' : 'Nữ'} · Đời {m.generation} ·{' '}
                          {m.branch})
                        </option>
                      ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={pickSpouseStatus}
                      onChange={(e) => setPickSpouseStatus(e.target.value as MarriageStatus)}
                      className="min-h-[34px] px-2 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-800"
                    >
                      <option value="married">Đang kết hôn</option>
                      <option value="first_wife">Vợ cả</option>
                      <option value="concubine">Vợ thứ / Kế thất</option>
                      <option value="remarried">Tái hôn</option>
                      <option value="widowed">Góa</option>
                      <option value="divorced">Ly hôn</option>
                      <option value="separated">Ly thân</option>
                    </select>
                    <input
                      type="number"
                      value={pickSpouseYear}
                      onChange={(e) => setPickSpouseYear(e.target.value)}
                      placeholder="Năm kết hôn"
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!pickSpouseId || relBusy}
                      onClick={async () => {
                        if (!pickSpouseId) return;
                        setRelBusy(true);
                        try {
                          const res = await onLinkSpouse(member.id, pickSpouseId, {
                            status: pickSpouseStatus,
                            marriageYear: pickSpouseYear ? Number(pickSpouseYear) : undefined,
                          });
                          setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                          if (res.ok) {
                            setShowLinkSpouseBox(false);
                            setPickSpouseId('');
                            setPickSpouseYear('');
                          }
                        } finally {
                          setRelBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      {relBusy ? 'Đang lưu...' : 'Tạo liên kết hôn nhân'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLinkSpouseBox(false)}
                      className="px-2.5 py-1.5 text-xs text-stone-600 hover:underline cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              {marriageInfos.length > 0 ? (
                <div className="space-y-2.5">
                  {marriageInfos.map(({ marriage, spouse }) => {
                    const role = spouse.gender === 'male' ? 'Chồng' : 'Vợ';
                    const details = [
                      role,
                      marriageInfos.length > 1 ? `Lần ${marriage.order}` : null,
                      formatMarriageStatusLabel(marriage.status),
                      marriage.marriageYear ? `KH ${marriage.marriageYear}` : null,
                      marriage.divorceYear ? `LH ${marriage.divorceYear}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    const isSynthetic = marriage.id.startsWith('SYN_');
                    const isEditingThis = editingMarriageId === marriage.id;
                    const unlinkKey = `spouse-${marriage.id}`;

                    return (
                      <div key={marriage.id} className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 min-w-0">
                            {renderRelativeLink(spouse, details, `-${marriage.id}`, marriage.note)}
                          </div>
                          {canEditDirectly && !isSynthetic && onUpdateMarriage && (
                            <button
                              type="button"
                              title="Sửa thông tin hôn nhân"
                              aria-label={`Sửa hôn nhân với ${spouse.fullName}`}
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
                              className="no-print w-9 h-9 rounded-xl border border-[#D8D1C4] bg-[#FAF8F4] text-stone-700 hover:bg-white hover:text-emerald-900 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {canEditDirectly && onUnlinkSpouse && (
                            <button
                              type="button"
                              title="Gỡ liên kết hôn nhân (không xóa hồ sơ)"
                              aria-label={`Gỡ liên kết hôn nhân với ${spouse.fullName}`}
                              onClick={() =>
                                setConfirmUnlinkKey((k) => (k === unlinkKey ? null : unlinkKey))
                              }
                              className="no-print w-9 h-9 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        {isEditingThis && onUpdateMarriage && (
                          <div className="rounded-xl border border-emerald-900/20 bg-[#FAF8F4] p-3 space-y-2 text-xs no-print">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={editMarriageStatus}
                                onChange={(e) =>
                                  setEditMarriageStatus(e.target.value as MarriageStatus)
                                }
                                className="min-h-[34px] px-2 rounded-lg border border-[#D8D1C4] bg-white"
                              >
                                <option value="married">Đang kết hôn</option>
                                <option value="first_wife">Vợ cả</option>
                                <option value="concubine">Vợ thứ / Kế thất</option>
                                <option value="remarried">Tái hôn</option>
                                <option value="widowed">Góa</option>
                                <option value="divorced">Ly hôn</option>
                                <option value="separated">Ly thân</option>
                              </select>
                              <input
                                type="number"
                                value={editMarriageYear}
                                onChange={(e) => setEditMarriageYear(e.target.value)}
                                placeholder="Năm kết hôn"
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                              />
                              <input
                                type="number"
                                value={editDivorceYear}
                                onChange={(e) => setEditDivorceYear(e.target.value)}
                                placeholder="Năm ly hôn"
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                              />
                            </div>
                            <input
                              type="text"
                              value={editMarriageNote}
                              onChange={(e) => setEditMarriageNote(e.target.value)}
                              placeholder="Ghi chú hôn nhân..."
                              className="w-full min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={relBusy}
                                onClick={async () => {
                                  setRelBusy(true);
                                  try {
                                    const res = await onUpdateMarriage(marriage.id, {
                                      status: editMarriageStatus,
                                      marriageYear: editMarriageYear
                                        ? Number(editMarriageYear)
                                        : undefined,
                                      divorceYear: editDivorceYear
                                        ? Number(editDivorceYear)
                                        : undefined,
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
                                className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-800 cursor-pointer"
                              >
                                Lưu hôn nhân
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMarriageId(null)}
                                className="px-2 py-1.5 text-stone-600 hover:underline cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          </div>
                        )}

                        {confirmUnlinkKey === unlinkKey && onUnlinkSpouse && (
                          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs no-print">
                            <span className="text-rose-900">
                              Gỡ liên kết hôn nhân với {spouse.fullName}?
                            </span>
                            <div className="flex items-center gap-1.5">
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
                                className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold hover:bg-rose-800 cursor-pointer"
                              >
                                Xác nhận
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUnlinkKey(null)}
                                className="px-2 py-1 text-stone-600 hover:underline cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-stone-500">Chưa có thông tin phối ngẫu.</p>
              )}
            </section>

            {/* 3. CON CÁI */}
            <section className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-lg font-semibold text-stone-900">
                  Con cái ({children.length})
                </h2>
                {canEditDirectly && (
                  <div className="flex flex-wrap items-center gap-1.5 no-print">
                    {onLinkParentChild && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowLinkChildBox((prev) => !prev);
                          setPickChildId('');
                          setRelNotice(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-800 hover:bg-white cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                        <span>Gắn Con sẵn có</span>
                      </button>
                    )}
                    {onCreateRelative && (
                      <button
                        type="button"
                        onClick={() => onCreateRelative(member, 'child')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-900 text-white text-[11px] font-medium hover:bg-emerald-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Tạo Con mới</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Inline Link Existing Child Form */}
              {canEditDirectly && showLinkChildBox && onLinkParentChild && (
                <div className="rounded-xl border border-emerald-900/20 bg-emerald-950/[0.03] p-3 space-y-2.5 no-print">
                  <p className="text-xs font-semibold text-emerald-950">
                    Gắn một thành viên đã có làm Con của {member.fullName}
                  </p>
                  <select
                    value={pickChildId}
                    onChange={(e) => setPickChildId(e.target.value)}
                    className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  >
                    <option value="">-- Chọn hồ sơ Con --</option>
                    {sortedActiveMembers
                      .filter((m) => !children.some((c) => c.id === m.id))
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} (Đời {m.generation} · {m.branch}
                          {m.birthYear ? ` · ${m.birthYear}` : ''})
                        </option>
                      ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!pickChildId || relBusy}
                      onClick={async () => {
                        if (!pickChildId) return;
                        setRelBusy(true);
                        try {
                          const role = member.gender === 'male' ? 'father' : 'mother';
                          const res = await onLinkParentChild(member.id, pickChildId, role, 'ruot');
                          setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                          if (res.ok) {
                            setShowLinkChildBox(false);
                            setPickChildId('');
                          }
                        } finally {
                          setRelBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      {relBusy ? 'Đang lưu...' : 'Xác nhận gắn Con'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLinkChildBox(false)}
                      className="px-2.5 py-1.5 text-xs text-stone-600 hover:underline cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              {children.length > 0 ? (
                <div className="space-y-2">
                  {children.map((ch) => {
                    const unlinkKey = `child-${ch.id}`;
                    const parentRoleForChild: 'father' | 'mother' =
                      ch.fatherId === member.id ? 'father' : 'mother';
                    return (
                      <div key={ch.id} className="space-y-1">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 min-w-0">
                            {renderRelativeLink(
                              ch,
                              ch.gender === 'male' ? 'Con trai' : 'Con gái',
                              '-c'
                            )}
                          </div>
                          {canEditDirectly && onUnlinkParentChild && (
                            <button
                              type="button"
                              title={`Gỡ liên kết con (${ch.fullName})`}
                              aria-label={`Gỡ liên kết con ${ch.fullName}`}
                              onClick={() =>
                                setConfirmUnlinkKey((k) => (k === unlinkKey ? null : unlinkKey))
                              }
                              className="no-print w-9 h-9 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        {confirmUnlinkKey === unlinkKey && onUnlinkParentChild && (
                          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs no-print">
                            <span className="text-rose-900">
                              Gỡ liên kết {member.fullName} khỏi hồ sơ {ch.fullName}?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={relBusy}
                                onClick={async () => {
                                  setRelBusy(true);
                                  try {
                                    const res = await onUnlinkParentChild(
                                      ch.id,
                                      parentRoleForChild
                                    );
                                    setRelNotice({
                                      type: res.ok ? 'ok' : 'err',
                                      text: res.message,
                                    });
                                    setConfirmUnlinkKey(null);
                                  } finally {
                                    setRelBusy(false);
                                  }
                                }}
                                className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold hover:bg-rose-800 cursor-pointer"
                              >
                                Xác nhận
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUnlinkKey(null)}
                                className="px-2 py-1 text-stone-600 hover:underline cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-stone-500">Chưa ghi nhận hồ sơ con.</p>
              )}
            </section>

            {/* 4. ANH CHỊ EM */}
            <section className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-lg font-semibold text-stone-900">
                  Anh chị em ({siblings.length})
                </h2>
                {canEditDirectly && onCreateRelative && (father || mother) && (
                  <button
                    type="button"
                    onClick={() => onCreateRelative(member, 'sibling')}
                    className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-800 hover:bg-white cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                    <span>Tạo Anh/Chị/Em</span>
                  </button>
                )}
              </div>
              {siblings.length > 0 ? (
                <div className="space-y-2">
                  {siblings.map((sb) =>
                    renderRelativeLink(sb, getSiblingRelationLabel(sb), '-s')
                  )}
                </div>
              ) : (
                <p className="text-xs text-stone-500">Chưa ghi nhận anh chị em cùng bậc.</p>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: DÒNG THỜI GIAN CÁ NHÂN */}
      {wallTab === 'timeline' && (
        <section className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-serif text-xl font-semibold text-stone-900">
              Dòng thời gian &amp; Dấu mốc của {member.fullName}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Tổng hợp các cột mốc sinh hạ, hôn nhân, con cái, kỷ niệm ảnh và sự kiện liên quan.
            </p>
          </div>

          {personalTimeline.length === 0 && relatedEvents.length === 0 ? (
            <p className="text-sm text-stone-500 py-6 text-center">
              Chưa có cột mốc thời gian nào được ghi nhận cho hồ sơ này.
            </p>
          ) : (
            <ol className="relative border-l-2 border-emerald-900/20 ml-3 space-y-5 pl-6">
              {personalTimeline.map((item, idx) => (
                <li key={`${item.year}-${idx}`} className="relative">
                  <span className="absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full bg-emerald-900 ring-4 ring-white" />
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-serif text-lg font-semibold text-emerald-950 tabular-nums">
                      {item.year}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-950/[0.06] text-[11px] font-semibold text-emerald-900">
                      {item.label}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-stone-900 mt-1">{item.title}</p>
                  {item.detail && <p className="text-xs text-stone-600 mt-0.5">{item.detail}</p>}
                </li>
              ))}
              {relatedEvents.map((ev) => (
                <li key={ev.id} className="relative">
                  <span className="absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full bg-amber-700 ring-4 ring-white" />
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-xs font-semibold text-amber-900">
                      {ev.lunarDate ? `Âm lịch ${ev.lunarDate}` : `${ev.day}/${ev.month}`}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-[11px] font-semibold text-amber-900">
                      Sự kiện dòng họ
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-stone-900 mt-1">{ev.title}</p>
                  {ev.description && (
                    <p className="text-xs text-stone-600 mt-0.5">{ev.description}</p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {/* TAB 4: ẢNH & TƯ LIỆU */}
      {wallTab === 'media' && (
        <section className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-900">
                Kho Ảnh, Video &amp; Tài liệu ({memberMedia.length})
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {visualMedia.length} ảnh/video · {documentMedia.length} tài liệu đính kèm
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canSelfManage && onQuickAttachMedia && (
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickAttach((prev) => !prev);
                    setAttachNotice(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đính kèm ảnh / tài liệu</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenGalleryForMember(member.id)}
                className="px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-emerald-950 hover:bg-stone-50 cursor-pointer"
              >
                Mở Thư viện chung →
              </button>
            </div>
          </div>

          {attachNotice && (
            <p
              role="status"
              className="text-xs font-medium text-emerald-950 bg-emerald-50 border border-emerald-900/20 rounded-lg px-3 py-2"
            >
              {attachNotice}
            </p>
          )}

          {canSelfManage && onQuickAttachMedia && showQuickAttach && (
            <form
              onSubmit={handleQuickAttachSubmit}
              className="rounded-xl border border-emerald-900/25 bg-[#FAF8F4] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-900">
                  Thêm tư liệu vào trang hồ sơ {member.fullName}
                </span>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Loại tư liệu"
                    value={attachType}
                    onChange={(e) => setAttachType(e.target.value as MediaType)}
                    className="min-h-[32px] px-2 rounded border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  >
                    <option value="image">Hình ảnh</option>
                    <option value="video">Video</option>
                    <option value="document">Tài liệu (PDF/Drive)</option>
                  </select>
                  <select
                    aria-label="Phạm vi hiển thị tư liệu"
                    value={attachVisibility}
                    onChange={(e) => setAttachVisibility(e.target.value as MediaVisibility)}
                    className="min-h-[32px] px-2 rounded border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  >
                    <option value="public">Công khai</option>
                    <option value="members">Nội bộ dòng họ</option>
                    <option value="private">Riêng tư</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={attachTitle}
                  onChange={(e) => setAttachTitle(e.target.value)}
                  placeholder="Tiêu đề ảnh, video hoặc tài liệu..."
                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                />
                <input
                  type="url"
                  required
                  value={attachUrl}
                  onChange={(e) => setAttachUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {attachType === 'document' && (
                    <select
                      aria-label="Phân loại tài liệu"
                      value={attachDocCategory}
                      onChange={(e) => setAttachDocCategory(e.target.value as DocumentCategory)}
                      className="min-h-[36px] px-2 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    >
                      {(Object.keys(DOC_CATEGORY_LABELS) as DocumentCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {DOC_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="number"
                    min={1800}
                    max={2100}
                    value={attachYear}
                    onChange={(e) => setAttachYear(e.target.value)}
                    placeholder="Năm chụp / lập"
                    className="w-32 min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={attachSaving}
                  className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {attachSaving ? 'Đang lưu...' : 'Lưu tư liệu'}
                </button>
              </div>
            </form>
          )}

          {visualMedia.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {visualMedia.map((item) => {
                const video = isVideoMedia(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenGalleryForMember(member.id)}
                    className="group text-left rounded-xl overflow-hidden border border-[#E6E1D6] bg-[#FAF8F4] hover:border-emerald-900/40 transition-colors cursor-pointer"
                  >
                    <div className="relative aspect-[4/3] bg-stone-200 overflow-hidden">
                      <img
                        src={getMediaThumbnailUrl(item) ?? undefined}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      {video && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-stone-950/75 text-white text-[10px] font-semibold inline-flex items-center gap-1">
                          <Film className="w-3 h-3" aria-hidden="true" />
                          Video
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-stone-900 truncate">{item.title}</p>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {item.yearTaken ? `Năm ${item.yearTaken}` : 'Tư liệu dòng họ'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {documentMedia.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-[#EFECE4]">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Tài liệu &amp; Văn bản đính kèm ({documentMedia.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {documentMedia.map((docItem) => (
                  <a
                    key={docItem.id}
                    href={docItem.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 p-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] hover:bg-white hover:border-emerald-900/40 transition-colors"
                  >
                    <FileText className="w-5 h-5 text-emerald-900 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-stone-900 truncate">{docItem.title}</p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {formatDocCategoryLabel(docItem.docCategory)}
                        {docItem.yearTaken ? ` · ${docItem.yearTaken}` : ''}
                      </p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {memberMedia.length === 0 && (
            <div className="py-10 text-center space-y-2">
              <ImageIcon className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
              <p className="text-sm text-stone-500">Chưa có ảnh hoặc tài liệu nào gắn với hồ sơ này.</p>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: QUẢN LÝ HỒ SƠ (4-Tier Self-Edit / Manager / Admin / Verification Flow) */}
      {wallTab === 'manage' && (
        <section
          data-testid="profile-manage-panel"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE4] pb-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-900">
                Quản lý Hồ sơ &amp; Quyền cập nhật
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Vai trò hiện tại của bạn:{' '}
                <strong className="text-emerald-950">{formatRoleTierLabel(roleTier)}</strong>
                {isOwnVerifiedProfile ? ' · Chính chủ hồ sơ này' : ''}
              </p>
            </div>

            {canEditDirectly && (
              <div className="flex flex-wrap items-center gap-2">
                {onAddNewMember && (
                  <button
                    type="button"
                    onClick={onAddNewMember}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-900/30 bg-emerald-50 text-emerald-950 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Thêm thành viên mới</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onEditMember(member)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mở trình sửa Gia phả đầy đủ</span>
                </button>
              </div>
            )}
          </div>

          {!isSignedIn ? (
            <div className="rounded-xl border border-emerald-900/20 bg-emerald-950/[0.03] p-5 space-y-3">
              <p className="font-serif text-lg font-semibold text-stone-900">
                Đăng nhập để quản lý hồ sơ cá nhân của bạn
              </p>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                Thành viên dòng họ sau khi đăng nhập bằng Gmail và được Ban Quản trị/Quản lý xác minh chính chủ có thể tự cập nhật ảnh bìa, ảnh đại diện, tiểu sử, quá trình công tác và thông tin liên hệ của mình ngay trên trang này.
              </p>
              {onSignIn && (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Đăng nhập bằng tài khoản Google</span>
                </button>
              )}
            </div>
          ) : !canSelfManage ? (
            <div className="rounded-xl border border-amber-900/25 bg-amber-50/60 p-5 space-y-3">
              <p className="font-serif text-lg font-semibold text-stone-900">
                {myMemberId
                  ? 'Bạn đang xem hồ sơ của thành viên khác'
                  : 'Tài khoản của bạn chưa được xác minh chính chủ'}
              </p>
              <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                {myMemberId
                  ? 'Với vai trò Người dùng, bạn có toàn quyền chỉnh sửa trang hồ sơ chính chủ của mình. Đối với hồ sơ của người thân khác, bạn có thể gửi Đề xuất hiệu đính ở mục Giới thiệu để Ban Quản lý duyệt.'
                  : 'Hãy gửi yêu cầu xác minh chính chủ gắn tài khoản Gmail với hồ sơ của bạn trong dòng họ. Sau khi Quản lý hoặc Admin duyệt, bạn sẽ mở khóa quyền tự quản lý trang hồ sơ cá nhân.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {myMemberId ? (
                  <button
                    type="button"
                    onClick={() => onSelectProfile(myMemberId)}
                    className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                  >
                    Chuyển tới Hồ sơ của tôi
                  </button>
                ) : (
                  onOpenVerification && (
                    <button
                      type="button"
                      onClick={onOpenVerification}
                      className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      Gửi yêu cầu xác minh chính chủ
                    </button>
                  )
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSelfSave} className="space-y-4">
              {selfNotice && (
                <p
                  role="status"
                  className="text-xs font-medium text-emerald-950 bg-emerald-50 border border-emerald-900/20 rounded-lg px-3.5 py-2.5"
                >
                  {selfNotice}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-stone-700">Tên tự / Tên khác</span>
                  <input
                    type="text"
                    value={draftOtherName}
                    onChange={(e) => setDraftOtherName(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-stone-700">Ngày sinh đầy đủ</span>
                  <input
                    type="text"
                    value={draftBirthDate}
                    onChange={(e) => setDraftBirthDate(e.target.value)}
                    placeholder="dd/mm/yyyy"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                  />
                </label>
                <div className="space-y-1">
                  <span className="text-xs font-medium text-stone-700">
                    Ảnh đại diện (Tải từ máy, Kho ảnh hoặc Link)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftPhotoUrl.startsWith('data:') ? '(Ảnh nén đã chọn từ thiết bị)' : draftPhotoUrl}
                      onChange={(e) => setDraftPhotoUrl(e.target.value)}
                      placeholder="https://... hoặc nhấn Chọn ảnh"
                      className="flex-1 min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoPickerState({ open: true, target: 'avatar', mode: 'draft' })
                      }
                      className="inline-flex items-center gap-1 px-2.5 min-h-[38px] rounded-lg border border-emerald-900/30 bg-emerald-50 text-emerald-950 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chọn / Tải</span>
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-medium text-stone-700">
                    Ảnh bìa tường hồ sơ (Tải từ máy, Kho ảnh hoặc Link)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftCoverUrl.startsWith('data:') ? '(Ảnh bìa nén đã chọn từ thiết bị)' : draftCoverUrl}
                      onChange={(e) => setDraftCoverUrl(e.target.value)}
                      placeholder="https://... hoặc nhấn Chọn ảnh"
                      className="flex-1 min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoPickerState({ open: true, target: 'cover', mode: 'draft' })
                      }
                      className="inline-flex items-center gap-1 px-2.5 min-h-[38px] rounded-lg border border-emerald-900/30 bg-emerald-50 text-emerald-950 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chọn / Tải</span>
                    </button>
                  </div>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-stone-700">Quê quán</span>
                  <input
                    type="text"
                    value={draftHometown}
                    onChange={(e) => setDraftHometown(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-stone-700">Nơi sinh</span>
                  <input
                    type="text"
                    value={draftBirthPlace}
                    onChange={(e) => setDraftBirthPlace(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-stone-700">Tỉnh / Thành phố cư trú</span>
                  <input
                    type="text"
                    value={draftProvince}
                    onChange={(e) => setDraftProvince(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-stone-700">Nghề nghiệp / Vai trò</span>
                  <input
                    type="text"
                    value={draftOccupation}
                    onChange={(e) => setDraftOccupation(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-stone-700">Quá trình công tác</span>
                <textarea
                  rows={2}
                  value={draftCareer}
                  onChange={(e) => setDraftCareer(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-stone-700">Tiểu sử &amp; Giới thiệu bản thân</span>
                <textarea
                  rows={3}
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900"
                />
              </label>

              {/* Private PII Self-Edit Section */}
              <div className="rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] p-4 space-y-3">
                <p className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-900" aria-hidden="true" />
                  <span>Thông tin liên hệ bảo mật (chỉ Chính chủ &amp; Ban Quản lý/Admin thấy)</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-stone-600">Số điện thoại</span>
                    <input
                      type="tel"
                      value={draftPhone}
                      onChange={(e) => setDraftPhone(e.target.value)}
                      placeholder="09xx xxx xxx"
                      className="w-full min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-stone-600">Gmail / Email liên hệ</span>
                    <input
                      type="email"
                      value={draftEmail}
                      onChange={(e) => setDraftEmail(e.target.value)}
                      placeholder="ten@gmail.com"
                      className="w-full min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-stone-600">Số CCCD</span>
                    <input
                      type="text"
                      value={draftCccd}
                      onChange={(e) => setDraftCccd(e.target.value)}
                      className="w-full min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-stone-600">Địa chỉ chi tiết</span>
                    <input
                      type="text"
                      value={draftAddress}
                      onChange={(e) => setDraftAddress(e.target.value)}
                      className="w-full min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-stone-600">Ghi chú nội bộ</span>
                  <input
                    type="text"
                    value={draftInternalNotes}
                    onChange={(e) => setDraftInternalNotes(e.target.value)}
                    className="w-full min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="submit"
                  disabled={selfSaving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>{selfSaving ? 'Đang lưu...' : 'Lưu thay đổi hồ sơ'}</span>
                </button>

                {canEditDirectly && onDeleteMember && (
                  <div>
                    {!confirmSoftDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmSoftDelete(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 text-rose-800 text-xs font-medium hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Xóa mềm hồ sơ (Thùng rác)</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5 text-xs">
                        <span className="text-rose-900 font-medium">Chuyển vào thùng rác?</span>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={handleConfirmSoftDelete}
                          className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold hover:bg-rose-800 cursor-pointer"
                        >
                          {deleting ? 'Đang xóa...' : 'Xác nhận'}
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
            </form>
          )}
        </section>
      )}

      {/* Unified Photo Picker Modal (Device Upload + Clan Library + Smart Drive/R2 Link) */}
      <PhotoPickerModal
        open={photoPickerState.open}
        target={photoPickerState.target}
        memberId={member.id}
        memberName={member.fullName}
        currentUrl={
          photoPickerState.target === 'avatar'
            ? photoPickerState.mode === 'draft'
              ? draftPhotoUrl
              : member.photoUrl
            : photoPickerState.mode === 'draft'
              ? draftCoverUrl
              : member.familyCoverUrl
        }
        allMedia={allMedia ?? memberMedia}
        storageConfig={storageConfig}
        canSaveToGallery={photoPickerState.mode === 'instant' && Boolean(onQuickAttachMedia || onQuickChangePhoto)}
        onSelectUrl={handlePhotoSelectedFromPicker}
        onClose={() => setPhotoPickerState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};
