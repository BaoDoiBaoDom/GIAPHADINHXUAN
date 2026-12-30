import type {
  BorderStyleId,
  WatermarkStyleId,
} from '../components/decorations/decorationTypes';
import type { ChronicleCalligraphyFontId } from './chronicleTheme';

export type Gender = 'male' | 'female';

export type Visibility = 'public' | 'private';

export type MediaVisibility = 'public' | 'members' | 'private';

export type ParentRelationType = 'ruot' | 'nuoi' | 'ke' | 'rieng';

export type MarriageStatus =
  | 'married'
  | 'first_wife'
  | 'concubine'
  | 'remarried'
  | 'widowed'
  | 'divorced'
  | 'separated';

export type TagCategory = 'DONG_HO' | 'CHI_NHANH' | 'NHOM' | 'KHAC';

export type TagInheritanceBase = 'khong' | 'con' | 'phu_he' | 'hau_due';

export type TagInheritance =
  | 'khong'
  | 'con'
  | 'phu_he'
  | 'hau_due'
  | 'khong_sp'
  | 'con_sp'
  | 'phu_he_sp'
  | 'hau_due_sp'
  | 'hau_due_va_hon_phoi';

export type MediaType = 'image' | 'video' | 'document';

export type DocumentCategory =
  | 'GIA_PHA_CO'
  | 'SAC_PHONG'
  | 'HOI_KY'
  | 'CHUNG_CHI'
  | 'KHAC';

export type MediaSource = 'drive' | 'drive_video' | 'r2' | 'youtube' | 'url';

export type EventCategory = 'CLAN_MEMORIAL' | 'MEMORIAL' | 'EVENT' | 'BIRTHDAY';

export type EventRepeat = 'HangNam' | 'MotLan';

export type EditRequestStatus = 'pending' | 'approved' | 'rejected';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export type UserRoleTier = 'guest' | 'verified_member' | 'manager' | 'admin';

export type ActiveTab =
  | 'home'
  | 'directory'
  | 'profile'
  | 'tree'
  | 'relationship'
  | 'stats'
  | 'events'
  | 'gallery'
  | 'chronicle'
  | 'timeline'
  | 'community'
  | 'funds'
  | 'map'
  | 'studio';

export type DirectorySubTab = 'dinhxuan' | 'inlaws' | 'living' | 'all' | 'isolated';

/**
 * Public genealogy profile stored in /members/{memberId}
 * Mirrors all non-PII columns of Google Sheet `ThanhVien` (Schema v4.2).
 */
export interface Member {
  id: string; // ID (e.g. DX0001)
  fullName: string; // HoTen
  otherName?: string; // TenKhac
  gender: Gender; // GioiTinh
  generation: number; // Computed or DoiGhiDe
  generationOverride?: number; // DoiGhiDe
  surnameOverride?: string; // DongHoGhiDe
  branch: string; // Primary chi/nhánh display label
  birthOrder?: number; // Thứ tự trong anh chị em
  birthDate?: string; // NgaySinh (dd/mm/yyyy or yyyy-mm-dd)
  birthYear?: number; // NamSinh
  deathDateSolar?: string; // NgayMat_Duong
  deathYear?: number; // Computed from NgayMat_Duong
  lunarMemorialDate?: string; // NgayMat_Am (e.g. "20/07")
  isLunarLeapDeath?: boolean; // NgayMat_NhuanAm
  isClanMemorial?: boolean; // ToChucGioDongHo
  isLiving: boolean; // TrangThai === 'Còn sống'
  fatherId?: string; // Cha_ID
  motherId?: string; // Me_ID
  fatherRelation?: ParentRelationType; // QuanHeCha (ruot / nuoi / ke / rieng)
  motherRelation?: ParentRelationType; // QuanHeMe (ruot / nuoi / ke / rieng)
  spouseIds: string[]; // Synced from HonNhan + legacy
  hometown?: string; // QueQuan
  birthPlace?: string; // NoiSinh
  province?: string; // TinhThanh
  burialPlace?: string; // NoiAnTang
  occupation?: string; // CongViec
  careerHistory?: string; // QuaTrinhCongTac
  biography?: string; // GhiChu
  photoUrl?: string; // Avatar_URL
  familyCoverUrl?: string; // AnhBiaGiaDinh_URL
  isDeleted?: boolean; // DaXoa
  deletedAt?: string; // NgayXoa (ISO timestamp for 30-day trash)
  deletedBy?: string; // NguoiXoa
  version?: number; // PhienBan
  visibility: Visibility; // RiengTu
  updatedBy?: string; // NguoiCapNhat
}

/**
 * Strictly isolated sensitive PII stored ONLY in /members/{memberId}/private/pii.
 * Never exposed to anonymous/public queries.
 */
export interface MemberPrivatePii {
  memberId: string;
  phone?: string; // SoDienThoai
  email?: string; // Gmail
  cccd?: string; // CCCD
  detailedAddress?: string; // DiaChiChiTiet
  internalNotes?: string; // GhiChuNoiBo
  updatedBy?: string;
}

/**
 * Multi-marriage record mirroring Sheet `HonNhan` (Schema v4.2).
 */
export interface Marriage {
  id: string; // ID_HonNhan (e.g. HN0001)
  husbandId: string; // Chong_ID
  wifeId: string; // Vo_ID
  status: MarriageStatus; // TrangThaiHonNhan
  marriageYear?: number; // NamKetHon
  divorceYear?: number; // NamLyHon
  order: number; // ThuTu
  note?: string; // GhiChu
  visibility: Visibility;
}

/**
 * Inherited clan tag / branch definition mirroring Sheet `The` (Schema v4.2).
 */
export interface ClanTag {
  id: string; // ID_The (e.g. THE0001)
  name: string; // TenThe
  category: TagCategory; // Loai
  color: string; // Mau (hex)
  inheritance: TagInheritance; // KeThua
  autoAssign: boolean; // TuDong
  description?: string; // MoTa
  order: number; // ThuTu
  visibility: Visibility;
}

/**
 * Tag assignment (with exclusion override) mirroring Sheet `GanThe` (Schema v4.2).
 */
export interface TagAssignment {
  id: string; // ID (e.g. GT00001)
  memberId: string; // ThanhVien_ID
  tagId: string; // The_ID
  exclude: boolean; // LoaiTru
  assignedBy?: string; // NguoiGan
  assignedAt?: string; // NgayGan
  visibility: Visibility;
}

/**
 * Computed lineage, patrilineal/maternal generation, and 2-axis custom tag info per member.
 */
export interface MemberCustomTagBadge {
  id: string;
  name: string;
  color: string;
  inherited: boolean;
  viaSpouse: boolean;
}

export interface LineageInfo {
  doi: number | null;
  effectiveDoi: number | null;
  doiLabel: string;
  dongHoId: string;
  dongHoName: string;
  dongHoColor: string;
  isBloodDinhXuan: boolean;
  isMaternalDinhXuan: boolean;
  maternalDoi: number | null;
  isInLawDinhXuan: boolean;
  isFormerInLawDinhXuan?: boolean;
  isInLawOnly: boolean;
  inLawLabel: string;
  inLawDoi: number | null;
  hasCycle: boolean;
  customTags: MemberCustomTagBadge[];
}

/**
 * 3-tier clan metrics separating Patrilineal Đinh Xuân, In-Laws Đinh Xuân, and Maternal/Other profiles.
 */
export interface ClanStatsSummary {
  totalProfiles: number;
  livingAll: Member[];
  deceasedAll: Member[];
  dxBloodAll: Member[];
  dxBloodLiving: Member[];
  dxBloodDeceased: Member[];
  dxBloodLivingMale: Member[];
  dxBloodLivingFemale: Member[];
  dxInLawLiving: Member[];
  dxInLawDeceased: Member[];
  dxFamilyLiving: Member[];
  dxElderlyLiving: Member[];
  otherProfiles: Member[];
}

export interface GenerationTableRow {
  generationKey: string; // "1", "2", ..., "unknown"
  generationNumber: number | null;
  label: string;
  total: number;
  male: number;
  female: number;
  living: number;
  deceased: number;
  bloodCount: number;
  inLawCount: number;
  sharePercent: number;
  livingRate: number;
  hasMe: boolean;
  isExternal?: boolean;
}

export interface GenerationTableTotals {
  total: number;
  male: number;
  female: number;
  living: number;
  deceased: number;
  bloodCount: number;
  inLawCount: number;
  livingRate: number;
}

export interface HiddenTagHint {
  tagName: string;
  hiddenInLaws: number;
  hiddenOthers: number;
  totalAll: number;
  summaryText: string;
}

/**
 * Photo/Video album mirroring Sheet `Album` (Schema v4.2).
 */
export interface Album {
  id: string; // ID_Album (e.g. ALB0001)
  memberId?: string; // ThanhVien_ID
  title: string; // TenAlbum
  description?: string; // MoTa
  coverMediaId?: string; // AnhBia_ID
  visibility: MediaVisibility; // QuyenXem (CONG_KHAI / NOI_BO / RIENG_TU)
}

/**
 * Unified photo & video item mirroring Sheet `KhoAnh` (Schema v4.2).
 */
export interface MediaItem {
  id: string; // ID_Anh (e.g. ANH0001)
  memberId?: string; // ThanhVien_ID
  albumId?: string; // Album_ID
  url: string; // URL_Anh
  thumbUrl?: string; // Thumb_URL
  title: string; // TieuDe
  caption?: string; // ChuThich
  photoType?: string; // LoaiAnh (CaNhan / GiaDinh / SuKien / TuLieu)
  mediaType: MediaType; // LoaiMedia (image / video / document)
  docCategory?: DocumentCategory; // PhanLoaiTaiLieu (for document items)
  fileFormat?: string; // DinhDang (pdf / doc / image / video / link)
  source?: MediaSource; // NguonMedia (drive / r2 / url)
  duration?: string; // ThoiLuong
  yearTaken?: number; // NamChup
  order: number; // ThuTu
  taggedMemberIds: string[]; // NguoiTrongAnh
  faceTagsJson?: string; // ToaDoGanThe
  hashOriginal?: string; // HashGoc
  hashPerceptual?: string; // HashTuongDong
  isDeleted?: boolean; // DaXoa
  deletedAt?: string; // NgayXoa (ISO timestamp for 30-day trash)
  deletedBy?: string; // NguoiXoa
  visibility: MediaVisibility; // QuyenXem (CONG_KHAI / NOI_BO / RIENG_TU)
}

/**
 * Clan event mirroring Sheet `SuKien` (Schema v4.2).
 */
export interface ClanEvent {
  id: string; // ID_SuKien (e.g. SK0001)
  title: string; // TenSuKien
  category: EventCategory;
  calendarType?: 'lunar' | 'solar'; // LoaiLich
  lunarDate?: string; // NgayDienRa (when lunar)
  solarDate?: string; // NgayDienRa (when solar)
  isLunarLeap?: boolean; // NhuanAm
  repeat?: EventRepeat; // LapLai
  remindDaysBefore?: number; // NhacTruocNgay
  month: number;
  day: number;
  location?: string;
  description?: string; // MoTa
  relatedMemberId?: string; // ThanhVien_ID
  visibility: Visibility;
}

/**
 * Historical chapter mirroring Sheet `LichSu` (Schema v4.2).
 */
export interface ChronicleChapter {
  id: string; // ID (e.g. LS001)
  section?: string; // Phan (e.g. LOI_TUA, PHAN_1, PHAN_2, PHAN_3)
  order: number; // ThuTu
  title: string; // TieuDe
  period?: string;
  summary?: string;
  content: string; // NoiDung
  updatedLabel?: string; // CapNhat
  visibility: Visibility;
}

/**
 * Key-value system setting mirroring Sheet `CauHinh` (Schema v4.2).
 */
export interface ClanSetting {
  key: string; // Khoa
  value: string; // GiaTri
  visibility: Visibility;
}

export interface EditRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  memberId: string;
  memberName: string;
  note: string;
  status: EditRequestStatus;
  createdAt?: string;
}

export interface VerificationRequest {
  id: string;
  uid: string;
  userEmail?: string;
  userDisplayName: string;
  memberId: string;
  memberName: string;
  note: string;
  status: VerificationStatus;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type LegacyRoleCode =
  | 'admin'
  | 'manager'
  | 'editor'
  | 'user'
  | 'verified_member'
  | 'guest'
  | 'viewer';

export interface UserAccountRecord {
  uid: string;
  displayName: string;
  email?: string;
  phone?: string;
  linkedMemberId?: string;
  verifiedMemberId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminRegistryRecord {
  uid: string;
  email: string;
  grantedAt?: string;
}

export interface ManagerRegistryRecord {
  uid: string;
  email: string;
  grantedAt?: string;
  grantedBy?: string;
}

export interface RoleBindingRecord {
  id: string;
  email: string;
  phone?: string;
  displayName?: string;
  role: LegacyRoleCode;
  memberId?: string;
  branchScope?: string;
  status: 'active' | 'revoked';
  note?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type HomeEventPreset =
  | 'default'
  | 'tet'
  | 'gio_to'
  | 'mung_tho'
  | 'thanh_minh'
  | 'vu_lan'
  | 'trung_thu'
  | 'hop_ho'
  | 'custom';

export type HomeBannerTone = 'emerald' | 'amber' | 'crimson' | 'stone' | 'glass';
export type HomeCardBorderStyle = 'none' | 'hairline' | 'double' | 'gold';
export type HomeCardBlur = 'none' | 'sm' | 'md';
export type HomeTitleBoxMode = 'floating' | 'glass' | 'framed';
export type HomeTextHalo = 'none' | 'soft' | 'strong';
export type HomeDoodleFit = 'cover' | 'contain';
export type HomeDoodleAspect = '21/9' | '16/9' | '4/3' | 'auto';
export type HomeDoodleFrameStyle = 'soft' | 'gold' | 'fade' | 'none';
export type HomeFestiveEffect = 'none' | 'petals' | 'lanterns';

export interface HomeFeaturedImage {
  url: string;
  caption?: string;
}

export interface HomeCustomizationConfig {
  layoutMode: 'minimal' | 'dashboard';
  showHeroBanner: boolean;
  showQuickStats: boolean;
  showUpcomingAlerts: boolean;
  showShortcuts: boolean;
  showChronicleQuote: boolean;
  density: 'airy' | 'balanced' | 'compact';
  // v5.1 Rich Home Studio fields
  eventPreset?: HomeEventPreset;
  eventDoodleUrl?: string;
  eventDoodleTitle?: string;
  backgroundImageUrl?: string;
  backgroundOpacity?: number; // 0 to 80 (%)
  bannerText?: string;
  bannerSubtext?: string;
  bannerTone?: HomeBannerTone;
  showFeaturedGallery?: boolean;
  featuredImages?: HomeFeaturedImage[];
  hiddenFeatures?: ActiveTab[];
  // Legacy Chronicle fields kept for backward compatibility
  borderStyle?: BorderStyleId;
  borderColor?: string;
  borderOpacity?: number; // 15 to 100 (%)
  borderThickness?: number; // 75 to 140 (%)
  watermarkType?: WatermarkStyleId;
  watermarkOpacity?: number; // 2 to 30 (%)
  watermarkScale?: number; // 55 to 140 (%)
  paperTexture?: boolean;
  // Typography & Calligraphy
  titleFont?: ChronicleCalligraphyFontId;
  mottoFont?: ChronicleCalligraphyFontId;
  bannerFont?: ChronicleCalligraphyFontId;
  titleColor?: string;
  mottoColor?: string;
  titleScale?: 'sm' | 'md' | 'lg';
  textHalo?: HomeTextHalo;
  bannerOpacity?: number; // 20 to 100 (%)
  showEventCountdown?: boolean;
  // v5.5 Background fine-tuning
  backgroundScrim?: number; // 0 to 90 (%)
  backgroundBlur?: number; // 0 to 12 (px)
  backgroundPosition?: 'top' | 'center' | 'bottom';
  // v5.5 Granular Card / Frame / Opacity controls
  cardOpacity?: number; // 0 to 100 (%)
  cardBlur?: HomeCardBlur;
  cardBorderStyle?: HomeCardBorderStyle;
  cardBorderColor?: string;
  cardBorderOpacity?: number; // 0 to 100 (%)
  titleBoxMode?: HomeTitleBoxMode;
  titleBoxOpacity?: number; // 0 to 100 (%)
  searchBoxOpacity?: number; // 25 to 100 (%)
  featuredLayout?: 'grid' | 'carousel';
  // v5.5 Doodle & Event framing controls
  doodleFit?: HomeDoodleFit;
  doodleAspect?: HomeDoodleAspect;
  doodleFocalY?: number; // 0 to 100 (%)
  doodleFrameStyle?: HomeDoodleFrameStyle;
  eventEndDate?: string; // YYYY-MM-DD optional auto-expiry
  festiveEffect?: HomeFestiveEffect;
}

export type AppUiVersion = 'v5';

export interface SyncManifest {
  version: number;
  updatedAt: string;
  collections: {
    members: number;
    marriages: number;
    tags: number;
    tagAssignments: number;
    albums: number;
    media: number;
    events: number;
    chronicles: number;
    settings: number;
  };
}

export type AuditAction =
  | 'THEM_MOI'
  | 'CHINH_SUA'
  | 'XOA_MEM'
  | 'KHOI_PHUC'
  | 'XOA_VINH_VIEN'
  | 'GOP_HO_SO'
  | 'CHUAN_HOA_MO_PHAN'
  | 'NHAP_DU_LIEU'
  | 'ROLLBACK'
  | 'XAC_THUC_THANH_VIEN';

export type AuditTable =
  | 'ThanhVien'
  | 'HonNhan'
  | 'KhoAnh'
  | 'Album'
  | 'The'
  | 'GanThe'
  | 'SuKien'
  | 'LichSu'
  | 'CauHinh'
  | 'HeThong'
  | 'TaiKhoan';

/**
 * Audit log entry mirroring Sheet `NhatKy` (Schema v4.2) for compliance and Rollback.
 */
export interface AuditLogEntry {
  id: string; // ID (e.g. NK000001)
  timestamp: string; // ThoiGian (ISO string)
  actorUid: string; // UID người thao tác
  actorEmail: string; // Email / nhãn hiển thị
  action: AuditAction; // HanhDong
  table: AuditTable; // Bang
  targetId: string; // ID_DoiTuong
  targetLabel?: string; // Tên đối tượng hiển thị
  oldValueJson?: string; // GiaTriCu (JSON snapshot)
  newValueJson?: string; // GiaTriMoi (JSON snapshot)
  note?: string; // GhiChu
}

export interface MemberFilter {
  search: string;
  subTab?: DirectorySubTab;
  includeInLaws?: boolean;
  generation: number | 'all';
  branch: string | 'all';
  tagId: string | 'all';
  gender: Gender | 'all';
  status: 'all' | 'living' | 'deceased';
  province: string | 'all';
  onlyClanMemorial: boolean;
  // Layer 2 drill-down from Bảng Đời (does NOT mutate Layer 1 table rows)
  drillGenerationKey?: string | null;
  drillStatus?: 'all' | 'living' | 'deceased';
  drillGender?: Gender | 'all';
}

export interface MemberMarriageInfo {
  marriage: Marriage;
  spouse: Member;
}

export interface ResolvedTreeSpouse {
  spouse: Member;
  marriage: Marriage;
  isDivorced: boolean;
  hasSharedChildren: boolean;
  displayIndex: number; // 1-based display index among visible tree spouses
  roleShortLabel: string; // e.g. 'Vợ cả', 'Vợ thứ', 'Vợ', 'Chồng', 'Vợ · Ly hôn'
}

export interface Tree5ChildNode {
  member: Member;
  spouses: Member[];
  spouseEntries?: ResolvedTreeSpouse[];
  grandchildren: Member[];
}

export interface Tree5Model {
  focus: Member;
  paternalGrandparents: Member[];
  maternalGrandparents: Member[];
  father?: Member;
  mother?: Member;
  parentSiblings: Member[];
  paternalAuntsUncles: Member[];
  maternalAuntsUncles: Member[];
  spouses: Member[];
  spouseEntries?: ResolvedTreeSpouse[];
  parentsDivorced?: boolean;
  paternalGpDivorced?: boolean;
  maternalGpDivorced?: boolean;
  olderSiblings: Member[];
  youngerSiblings: Member[];
  children: Tree5ChildNode[];
}

export interface KinshipPathStep {
  member: Member;
  edgeToNext: string;
}

export interface KinshipResult {
  connected: boolean;
  personA: Member;
  personB: Member;
  aCallsB: string;
  bCallsA: string;
  relationType: 'same' | 'spouse' | 'direct' | 'collateral' | 'inlaw' | 'distant';
  summary: string;
  stepSummary?: string;
  commonAncestor?: Member;
  generationDiff: number;
  pathFromA: Member[];
  pathFromB: Member[];
  pathSteps: KinshipPathStep[];
  missingYearMembers: Member[];
}

export interface LongevityTier {
  code?: 'bach_tue' | 'thuong_thuong_tho' | 'dai_tho' | 'thuong_tho' | 'tho';
  title?: string;
  label: string;
  minAge: number;
  maxAge: number;
  members: Member[];
}

export interface ClanStats {
  total: number;
  living: number;
  deceased: number;
  maleCount: number;
  femaleCount: number;
  clanMemorialCount: number;
  maxGeneration: number;
  byGeneration: Array<{ generation: number; count: number; living: number; members: Member[] }>;
  byBranch: Array<{ branch: string; count: number; living: number; members: Member[] }>;
  byProvince: Array<{ province: string; count: number; living: number; members: Member[] }>;
  longevityTiers: LongevityTier[];
}

export interface FullMigrationReport {
  schemaVersion: string;
  isMultiSheetBundle: boolean;
  members: Member[];
  privatePii: MemberPrivatePii[];
  marriages: Marriage[];
  tags: ClanTag[];
  tagAssignments: TagAssignment[];
  albums: Album[];
  media: MediaItem[];
  events: ClanEvent[];
  chronicles: ChronicleChapter[];
  settings: ClanSetting[];
  roleBindings?: RoleBindingRecord[];
  auditLogs?: AuditLogEntry[];
  deduplicatedAlbumsCount?: number;
  privatizedAvatarsCount?: number;
  skipped: number;
  warnings: string[];
  orphanParentRefs: number;
  burialLocationsCount: number;
}

/* ============================================================================
 * v5.4: Community Chat, Private Inbox, Clan Funds, Scholarships & AI OCR
 * ============================================================================ */

export type ClanMessageStatus = 'approved' | 'pending' | 'hidden';

export interface ClanMessage {
  id: string;
  senderType: 'member' | 'guest';
  senderUid?: string;
  senderMemberId?: string;
  senderName: string;
  senderGeneration?: number;
  senderBranch?: string;
  content: string;
  status: ClanMessageStatus;
  isPinned: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type InboxThreadStatus = 'new' | 'in_progress' | 'resolved';

export interface InboxReplyItem {
  senderName: string;
  senderRole: 'admin' | 'manager' | 'member';
  text: string;
  createdAtIso: string;
}

export interface InboxThread {
  id: string;
  senderType: 'member' | 'guest';
  senderUid: string;
  senderName: string;
  contactInfo?: string;
  subject: string;
  message: string;
  status: InboxThreadStatus;
  replies: InboxReplyItem[];
  createdAt?: string;
  updatedAt?: string;
}

export type ClanFundType = 'income' | 'expense';

export type ClanFundCategory =
  | 'cong_duc'
  | 'khuyen_hoc'
  | 'tu_bo'
  | 'gio_to'
  | 'khac';

export interface ClanFundTransaction {
  id: string;
  type: ClanFundType;
  category: ClanFundCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  title: string;
  contributorName?: string;
  memberId?: string;
  note?: string;
  visibility: Visibility;
  updatedBy?: string;
}

export type ScholarshipLevel =
  | 'quoc_gia'
  | 'cap_tinh'
  | 'dai_hoc'
  | 'cap_huyen'
  | 'hoc_sinh_gioi'
  | 'khac';

export interface ScholarshipAward {
  id: string;
  memberId?: string;
  studentName: string;
  year: number;
  level: ScholarshipLevel;
  achievement: string;
  rewardAmount: number;
  school?: string;
  note?: string;
  visibility: Visibility;
  updatedBy?: string;
}

export interface OcrMemberCandidate {
  tempId: string;
  selected: boolean;
  fullName: string;
  otherName?: string;
  gender: Gender;
  generation: number;
  branch: string;
  birthYear?: number;
  deathYear?: number;
  lunarMemorialDate?: string;
  isLiving: boolean;
  fatherName?: string;
  motherName?: string;
  spouseName?: string;
  burialPlace?: string;
  hometown?: string;
  notes?: string;
  confidence?: 'high' | 'medium' | 'low';
}

