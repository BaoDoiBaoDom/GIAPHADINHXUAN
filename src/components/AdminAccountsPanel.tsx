import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Smartphone,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminRegistryRecord,
  LegacyRoleCode,
  ManagerRegistryRecord,
  Member,
  MemberPrivatePii,
  RoleBindingRecord,
  UserAccountRecord,
} from '../types/genealogy';
import {
  buildSyntheticPhoneEmail,
  buildUnifiedAccountDirectory,
  filterUnifiedAccounts,
  formatVietnamPhoneDisplay,
  isBootstrapAdminEmail,
  isSyntheticPhoneEmail,
  isValidGmailOrEmail,
  LEGACY_ROLE_LABELS,
  makeRoleBindingDocId,
  normalizeEmail,
  normalizeRoleTo4Tier,
  normalizeVietnamesePhone,
  type UnifiedAccountRow,
} from '../utils/rbacTools';
import { normalizeTextVi } from '../utils/lineage';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_EMAILS,
  formatFriendlyCloudError,
  PRIMARY_OWNER_EMAIL,
} from '../lib/firebase';

interface AdminAccountsPanelProps {
  isAdmin: boolean;
  canManage?: boolean;
  members: Member[];
  privatePiiMap?: Record<string, MemberPrivatePii>;
  userAccounts: UserAccountRecord[];
  adminRecords: AdminRegistryRecord[];
  managerRecords?: ManagerRegistryRecord[];
  roleBindings: RoleBindingRecord[];
  onSaveRoleBinding: (binding: RoleBindingRecord, linkedUid?: string) => Promise<void>;
  onDeleteRoleBinding: (bindingId: string) => Promise<void>;
  onToggleAdminGrant?: (uid: string, email: string, grant: boolean) => Promise<void>;
  onToggleManagerGrant?: (uid: string, email: string, grant: boolean) => Promise<void>;
  onSyncGasAccounts?: () => Promise<{
    syncedBindings: number;
    updatedUsers: number;
    grantedRoles: number;
  }>;
  onStatusMessage: (msg: string) => void;
}

type QuickFilterChip = 'all' | 'unlinked' | 'missing_phone' | 'phone_only' | 'revoked';
type AccountIdMode = 'gmail' | 'phone_only';

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'warning';
  execute: () => Promise<void>;
}

const ROLE_BADGE_STYLE: Record<LegacyRoleCode, string> = {
  admin: 'bg-emerald-50 border-emerald-900/25 text-emerald-950',
  manager: 'bg-sky-50 border-sky-900/25 text-sky-950',
  editor: 'bg-sky-50 border-sky-900/25 text-sky-950',
  user: 'bg-amber-50 border-amber-900/25 text-amber-950',
  verified_member: 'bg-amber-50 border-amber-900/25 text-amber-950',
  guest: 'bg-stone-100 border-stone-300 text-stone-700',
  viewer: 'bg-stone-100 border-stone-300 text-stone-700',
};

export const AdminAccountsPanel: React.FC<AdminAccountsPanelProps> = ({
  isAdmin,
  canManage = isAdmin,
  members,
  privatePiiMap = {},
  userAccounts,
  adminRecords,
  managerRecords = [],
  roleBindings,
  onSaveRoleBinding,
  onDeleteRoleBinding,
  onToggleAdminGrant,
  onToggleManagerGrant,
  onSyncGasAccounts,
  onStatusMessage,
}) => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<LegacyRoleCode | 'all'>('all');
  const [quickFilter, setQuickFilter] = useState<QuickFilterChip>('all');
  const [busy, setBusy] = useState(false);

  // Modal state for Add / Edit Role Binding
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [editingIsBootstrap, setEditingIsBootstrap] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | undefined>(undefined);
  const [idMode, setIdMode] = useState<AccountIdMode>('gmail');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formRole, setFormRole] = useState<LegacyRoleCode>('verified_member');
  const [formMemberId, setFormMemberId] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [formBranchScope, setFormBranchScope] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formStatus, setFormStatus] = useState<'active' | 'revoked'>('active');
  const [formError, setFormError] = useState<string | null>(null);

  // In-app confirmation dialog (replaces window.confirm)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => !m.isDeleted)
        .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi')),
    [members]
  );

  const memberById = useMemo(() => new Map(activeMembers.map((m) => [m.id, m])), [activeMembers]);

  const unifiedRows = useMemo(
    () =>
      buildUnifiedAccountDirectory({
        userAccounts,
        adminRecords,
        managerRecords,
        roleBindings,
        members: activeMembers,
        privatePiiMap,
        bootstrapAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
        bootstrapAdminEmails: BOOTSTRAP_ADMIN_EMAILS,
      }),
    [userAccounts, adminRecords, managerRecords, roleBindings, activeMembers, privatePiiMap]
  );

  const filteredRows = useMemo(() => {
    const base = filterUnifiedAccounts(unifiedRows, search, roleFilter);
    if (quickFilter === 'all') return base;
    return base.filter((row) => {
      if (quickFilter === 'unlinked') return !row.memberId;
      if (quickFilter === 'missing_phone') return !row.phone;
      if (quickFilter === 'phone_only') return isSyntheticPhoneEmail(row.email);
      if (quickFilter === 'revoked') return row.status === 'revoked';
      return true;
    });
  }, [unifiedRows, search, roleFilter, quickFilter]);

  const stats = useMemo(() => {
    let admins = 0;
    let managers = 0;
    let verified = 0;
    let identified = 0;
    let unlinked = 0;
    let missingPhone = 0;
    let phoneOnly = 0;
    let revoked = 0;
    for (const r of unifiedRows) {
      if (!r.memberId) unlinked++;
      if (!r.phone) missingPhone++;
      if (isSyntheticPhoneEmail(r.email)) phoneOnly++;
      if (r.status === 'revoked') {
        revoked++;
        continue;
      }
      if (r.role4Tier === 'admin') admins++;
      else if (r.role4Tier === 'manager') managers++;
      else if (r.role4Tier === 'verified_member') verified++;
      if (r.memberId) identified++;
    }
    return {
      total: unifiedRows.length,
      admins,
      managers,
      verified,
      identified,
      unlinked,
      missingPhone,
      phoneOnly,
      revoked,
    };
  }, [unifiedRows]);

  // Diacritic-insensitive member search picker
  const memberPickerResults = useMemo(() => {
    const qNorm = normalizeTextVi(memberSearch);
    const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
    const list =
      tokens.length === 0
        ? activeMembers.slice(0, 30)
        : activeMembers.filter((m) => {
            const pii = privatePiiMap[m.id];
            const hay = normalizeTextVi(
              [
                m.fullName,
                m.otherName ?? '',
                m.id,
                `doi ${m.generation}`,
                m.branch ?? '',
                m.birthYear ? String(m.birthYear) : '',
                pii?.phone ?? '',
                pii?.email ?? '',
              ].join(' ')
            );
            return tokens.every((tok) => hay.includes(tok));
          });
    return list.slice(0, 40);
  }, [activeMembers, memberSearch, privatePiiMap]);

  // Warn if chosen memberId is already linked to another active account
  const duplicateMemberAccount = useMemo(() => {
    if (!formMemberId) return null;
    const currentEmailNorm =
      idMode === 'phone_only'
        ? buildSyntheticPhoneEmail(formPhone)
        : normalizeEmail(formEmail);
    return (
      unifiedRows.find(
        (r) =>
          r.status === 'active' &&
          r.memberId === formMemberId &&
          r.roleBinding?.id !== editingId &&
          normalizeEmail(r.email) !== currentEmailNorm
      ) ?? null
    );
  }, [formMemberId, formEmail, formPhone, idMode, editingId, unifiedRows]);

  // ESC closes open modal or confirmation dialog
  useEffect(() => {
    if (!modalOpen && !pendingConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        if (pendingConfirm) {
          setPendingConfirm(null);
        } else if (modalOpen) {
          setModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, pendingConfirm, busy]);

  const resetForm = () => {
    setIsEditingExisting(false);
    setEditingIsBootstrap(false);
    setEditingId(null);
    setEditingUid(undefined);
    setIdMode('gmail');
    setFormEmail('');
    setFormPhone('');
    setFormDisplayName('');
    setFormRole('verified_member');
    setFormMemberId('');
    setMemberSearch('');
    setMemberPickerOpen(false);
    setFormBranchScope('');
    setFormNote('');
    setFormStatus('active');
    setFormError(null);
  };

  const handleOpenCreateModal = (initialMode: AccountIdMode = 'gmail') => {
    resetForm();
    setIdMode(initialMode);
    setModalOpen(true);
  };

  const handleLoadRowToModal = (row: UnifiedAccountRow) => {
    const phoneOnly = isSyntheticPhoneEmail(row.email);
    setIsEditingExisting(true);
    setEditingIsBootstrap(row.isBootstrapAdmin || isBootstrapAdminEmail(row.email));
    setEditingId(row.roleBinding?.id ?? makeRoleBindingDocId(row.email));
    setEditingUid(row.uid);
    setIdMode(phoneOnly ? 'phone_only' : 'gmail');
    setFormEmail(phoneOnly ? '' : row.email);
    setFormPhone(row.phone ?? '');
    setFormDisplayName(row.displayName);
    const tier = normalizeRoleTo4Tier(row.effectiveRole);
    setFormRole(
      tier === 'admin'
        ? 'admin'
        : tier === 'manager'
          ? 'manager'
          : tier === 'verified_member'
            ? 'verified_member'
            : 'viewer'
    );
    setFormMemberId(row.memberId ?? '');
    setMemberSearch('');
    setMemberPickerOpen(false);
    setFormBranchScope(row.branchScope ?? '');
    setFormNote(row.note ?? '');
    setFormStatus(row.status);
    setFormError(null);
    setModalOpen(true);
  };

  const handlePickMember = (member: Member) => {
    setFormMemberId(member.id);
    setMemberPickerOpen(false);
    setMemberSearch('');
    const pii = privatePiiMap[member.id];
    if (!formDisplayName.trim()) {
      setFormDisplayName(member.fullName);
    }
    if (!formBranchScope.trim() && member.branch) {
      setFormBranchScope(member.branch);
    }
    if (!formPhone.trim() && pii?.phone) {
      setFormPhone(normalizeVietnamesePhone(pii.phone));
    }
    if (idMode === 'gmail' && !isEditingExisting && !formEmail.trim() && pii?.email) {
      setFormEmail(normalizeEmail(pii.email));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedPhone = normalizeVietnamesePhone(formPhone);
    const phoneDigitsCount = normalizedPhone.replace(/\D/g, '').length;

    let effectiveEmail = '';
    if (idMode === 'phone_only') {
      if (!normalizedPhone || phoneDigitsCount < 9 || phoneDigitsCount > 15) {
        setFormError(
          'Vui lòng nhập Số điện thoại di động hợp lệ (9–15 chữ số, ví dụ: 0912345678).'
        );
        return;
      }
      effectiveEmail = buildSyntheticPhoneEmail(normalizedPhone);
    } else {
      const cleanEmail = normalizeEmail(formEmail);
      if (!isValidGmailOrEmail(cleanEmail)) {
        setFormError(
          'Vui lòng nhập địa chỉ Gmail hợp lệ (vd: ten@gmail.com) hoặc chuyển sang chế độ "Chỉ dùng SĐT (không có Gmail)".'
        );
        return;
      }
      if (formPhone.trim() && (phoneDigitsCount < 9 || phoneDigitsCount > 15)) {
        setFormError('Số điện thoại không hợp lệ (cần 9–15 chữ số, vd: 0912345678).');
        return;
      }
      effectiveEmail = cleanEmail;
    }

    const lockedBootstrap = editingIsBootstrap || isBootstrapAdminEmail(effectiveEmail);
    const finalRole: LegacyRoleCode = lockedBootstrap ? 'admin' : formRole;
    const finalStatus: 'active' | 'revoked' = lockedBootstrap ? 'active' : formStatus;

    setFormError(null);
    setBusy(true);
    try {
      const binding: RoleBindingRecord = {
        id: editingId || makeRoleBindingDocId(effectiveEmail),
        email: effectiveEmail,
        phone: normalizedPhone || undefined,
        displayName: formDisplayName.trim() || undefined,
        role: finalRole,
        memberId: formMemberId || undefined,
        branchScope: formBranchScope.trim() || undefined,
        status: finalStatus,
        note: formNote.trim() || undefined,
      };
      await onSaveRoleBinding(binding, editingUid);
      const labelTarget = isSyntheticPhoneEmail(effectiveEmail)
        ? `SĐT ${formatVietnamPhoneDisplay(normalizedPhone)}`
        : effectiveEmail;
      onStatusMessage(
        `Đã lưu phân quyền cho ${labelTarget} (${LEGACY_ROLE_LABELS[finalRole]})${
          formMemberId ? ` · Gắn hồ sơ ${formMemberId}` : ''
        }.`
      );
      setModalOpen(false);
      resetForm();
    } catch (err) {
      setFormError(
        formatFriendlyCloudError(
          err,
          'Không thể lưu phân quyền lên Firestore. Kiểm tra kết nối và quyền Quản trị.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const runConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setBusy(true);
    try {
      await pendingConfirm.execute();
      setPendingConfirm(null);
    } catch (err) {
      onStatusMessage(formatFriendlyCloudError(err, 'Thao tác phân quyền thất bại.'));
      setPendingConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const selectedMemberObj = formMemberId ? memberById.get(formMemberId) : undefined;

  return (
    <section
      className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4"
      data-testid="admin-accounts-rbac-panel"
    >
      {/* Header + Primary Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE4] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-900" aria-hidden="true" />
            <h3 className="font-serif text-lg font-semibold text-stone-900">
              Quản trị Phân quyền 4 cấp &amp; Danh bạ Tài khoản ({stats.total})
            </h3>
          </div>
          <p className="text-xs text-stone-600">
            Hỗ trợ cả tài khoản <strong>Gmail</strong> và tài khoản <strong>Chỉ dùng Số điện thoại (Mã PIN 6 số)</strong> cho cô/bác lớn tuổi không có Gmail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleOpenCreateModal('gmail')}
                data-testid="rbac-open-create-btn"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cấp quyền mới</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleOpenCreateModal('phone_only')}
                data-testid="rbac-open-create-phone-btn"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-amber-900/25 bg-amber-50 text-amber-950 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>+ Thêm cô/bác bằng SĐT</span>
              </button>
            </>
          )}
          {isAdmin && onSyncGasAccounts && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await onSyncGasAccounts();
                  const totalChanges = res.syncedBindings + res.updatedUsers + res.grantedRoles;
                  onStatusMessage(
                    totalChanges > 0
                      ? `Đã đồng bộ tài khoản GAS: +${res.syncedBindings} bản ghi phân quyền/SĐT, cập nhật ${res.updatedUsers} tài khoản đã đăng nhập, cấp ${res.grantedRoles} quyền.`
                      : 'Danh bạ tài khoản, số điện thoại và phân quyền đã đồng bộ đầy đủ với hồ sơ GAS.'
                  );
                } catch (err) {
                  onStatusMessage(
                    formatFriendlyCloudError(
                      err,
                      'Không thể đồng bộ toàn bộ tài khoản GAS lên Firestore. Vui lòng kiểm tra kết nối.'
                    )
                  );
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg border border-emerald-900/25 bg-emerald-50 text-emerald-950 text-xs font-medium hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Đồng bộ từ GAS</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Tier Summary Metrics */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
        <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-900/20 text-emerald-950 tabular-nums">
          Quản trị (Admin): {stats.admins}
        </span>
        <span className="px-2.5 py-1 rounded-md bg-sky-50 border border-sky-900/20 text-sky-950 tabular-nums">
          Quản lý (Manager): {stats.managers}
        </span>
        <span className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-900/20 text-amber-950 tabular-nums">
          Người dùng: {stats.verified}
        </span>
        <span className="px-2.5 py-1 rounded-md bg-stone-100 border border-stone-300 text-stone-700 tabular-nums">
          Đã gắn hồ sơ: {stats.identified}
        </span>
        {stats.phoneOnly > 0 && (
          <span className="px-2.5 py-1 rounded-md bg-amber-50/70 border border-amber-900/20 text-amber-950 tabular-nums">
            Chỉ dùng SĐT: {stats.phoneOnly}
          </span>
        )}
      </div>

      {/* Search + Role Select + Quick Filter Chips */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-8 relative">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo Gmail, số điện thoại, tên hiển thị, mã hồ sơ (vd: DX-04-001)..."
              data-testid="rbac-account-search"
              className="w-full min-h-[40px] pl-9 pr-9 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <select
            aria-label="Lọc theo vai trò phân quyền"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as LegacyRoleCode | 'all')}
            className="sm:col-span-4 min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-800"
          >
            <option value="all">Tất cả 4 cấp quyền ({unifiedRows.length})</option>
            <option value="admin">Cấp 4: Quản trị viên (Admin)</option>
            <option value="manager">Cấp 3: Quản lý (Manager)</option>
            <option value="verified_member">Cấp 2: Người dùng (Đã xác thực)</option>
            <option value="viewer">Cấp 1: Khách (Guest)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {(
            [
              { id: 'all', label: `Tất cả (${unifiedRows.length})` },
              { id: 'unlinked', label: `Chưa gắn hồ sơ (${stats.unlinked})` },
              { id: 'missing_phone', label: `Thiếu SĐT (${stats.missingPhone})` },
              { id: 'phone_only', label: `Chỉ dùng SĐT (${stats.phoneOnly})` },
              { id: 'revoked', label: `Đã thu hồi (${stats.revoked})` },
            ] as Array<{ id: QuickFilterChip; label: string }>
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setQuickFilter(chip.id)}
              className={`px-2.5 py-1 rounded-md border font-medium transition-colors cursor-pointer ${
                quickFilter === chip.id
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-[#FCFBF8] text-stone-700 border-[#E2DDD1] hover:border-emerald-900/35'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Unified Sticky-Header Table */}
      <div className="border border-[#E6E1D6] rounded-xl overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="p-6 text-center text-xs text-stone-500">
            Không tìm thấy tài khoản nào khớp bộ lọc hiện tại.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 shadow-[0_1px_0_0_#E6E1D6]">
                <tr className="bg-[#F9F7F2] text-[11px] font-semibold text-stone-600">
                  <th className="py-2.5 px-3">Tài khoản / Gmail &amp; SĐT</th>
                  <th className="py-2.5 px-3">Vai trò 4 cấp</th>
                  <th className="py-2.5 px-3">Định danh hồ sơ Gia phả</th>
                  <th className="py-2.5 px-3">Trạng thái &amp; Nguồn</th>
                  {isAdmin && <th className="py-2.5 px-3 text-right">Thao tác phân quyền</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {filteredRows.map((row) => {
                  const phoneOnly = isSyntheticPhoneEmail(row.email);
                  const accountLabel = phoneOnly
                    ? formatVietnamPhoneDisplay(row.phone) || row.displayName
                    : row.email;

                  return (
                    <tr
                      key={row.key}
                      className={`hover:bg-[#FCFBF8] transition-colors ${
                        row.status === 'revoked' ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="py-3 px-3 align-top">
                        <div className="font-semibold text-stone-900 flex items-center gap-1.5 flex-wrap">
                          <span>{row.displayName}</span>
                          {row.isBootstrapAdmin && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-950 text-amber-200 uppercase tracking-wider">
                              Gốc
                            </span>
                          )}
                        </div>
                        {phoneOnly ? (
                          <div className="flex items-center gap-1 text-[11px] text-amber-900 font-medium mt-0.5">
                            <Smartphone className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Đăng nhập SĐT (Không dùng Gmail)</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-[11px] text-emerald-900 font-mono mt-0.5">
                            <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{row.email}</span>
                          </div>
                        )}
                        {row.phone && (
                          <div className="flex items-center gap-1 text-[11px] text-stone-700 font-mono mt-0.5">
                            <Phone className="w-3 h-3 shrink-0 text-stone-400" aria-hidden="true" />
                            <span>{formatVietnamPhoneDisplay(row.phone) || row.phone}</span>
                          </div>
                        )}
                        {row.note && (
                          <p className="text-[11px] text-stone-500 mt-1 line-clamp-2">{row.note}</p>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            ROLE_BADGE_STYLE[row.effectiveRole] ?? ROLE_BADGE_STYLE.viewer
                          }`}
                        >
                          <Shield className="w-3 h-3" aria-hidden="true" />
                          <span>{LEGACY_ROLE_LABELS[row.effectiveRole]}</span>
                        </span>
                        {row.branchScope && (
                          <div className="text-[11px] text-stone-500 mt-1">
                            Phạm vi: {row.branchScope}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top">
                        {row.memberId ? (
                          <div className="space-y-0.5">
                            <div className="inline-flex items-center gap-1 font-medium text-stone-900">
                              <UserCheck className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
                              <span>{row.memberName || row.memberId}</span>
                            </div>
                            <div className="font-mono text-[10px] text-stone-500">
                              {row.memberId}
                            </div>
                          </div>
                        ) : (
                          <span className="text-stone-400 italic">Chưa gắn hồ sơ</span>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="flex items-center gap-1 text-[11px] font-medium">
                          {row.status === 'active' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                          )}
                          <span
                            className={row.status === 'active' ? 'text-emerald-900' : 'text-rose-800'}
                          >
                            {row.status === 'active' ? 'Đang hiệu lực' : 'Đã thu hồi'}
                          </span>
                        </div>
                        <div className="text-[10px] text-stone-500 mt-0.5">{row.sourceLabel}</div>
                      </td>

                      {isAdmin && (
                        <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleLoadRowToModal(row)}
                              className="px-2.5 py-1 rounded-md border border-[#D8D1C4] bg-white text-[11px] font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                            >
                              Sửa
                            </button>

                            {row.uid && !row.isBootstrapAdmin && !row.hasAdminDoc && onToggleManagerGrant && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  if (row.hasManagerDoc) {
                                    setPendingConfirm({
                                      title: 'Gỡ quyền Quản lý (Manager)?',
                                      description: `Tài khoản ${accountLabel} sẽ không còn quyền chỉnh sửa toàn họ và phê duyệt hồ sơ.`,
                                      confirmLabel: 'Xác nhận gỡ Quản lý',
                                      tone: 'warning',
                                      execute: async () => {
                                        await onToggleManagerGrant(row.uid!, row.email, false);
                                        onStatusMessage(
                                          `Đã thu hồi quyền Quản lý của ${accountLabel}.`
                                        );
                                      },
                                    });
                                  } else {
                                    void (async () => {
                                      setBusy(true);
                                      try {
                                        await onToggleManagerGrant(row.uid!, row.email, true);
                                        onStatusMessage(
                                          `Đã cấp quyền Quản lý (Manager) cho ${accountLabel}.`
                                        );
                                      } catch (err) {
                                        onStatusMessage(
                                          formatFriendlyCloudError(
                                            err,
                                            'Không thể cấp quyền Quản lý lúc này.'
                                          )
                                        );
                                      } finally {
                                        setBusy(false);
                                      }
                                    })();
                                  }
                                }}
                                className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                                  row.hasManagerDoc
                                    ? 'border border-sky-200 text-sky-900 hover:bg-sky-50'
                                    : 'bg-sky-800 text-white hover:bg-sky-700'
                                }`}
                              >
                                {row.hasManagerDoc ? 'Gỡ Quản lý' : 'Cấp Quản lý'}
                              </button>
                            )}

                            {row.uid && !row.isBootstrapAdmin && onToggleAdminGrant && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  if (row.hasAdminDoc) {
                                    setPendingConfirm({
                                      title: 'Hạ quyền Quản trị viên (Admin)?',
                                      description: `Tài khoản ${accountLabel} sẽ bị thu hồi quyền Quản trị hệ thống (/admins).`,
                                      confirmLabel: 'Xác nhận hạ Admin',
                                      tone: 'danger',
                                      execute: async () => {
                                        await onToggleAdminGrant(row.uid!, row.email, false);
                                        onStatusMessage(
                                          `Đã thu hồi quyền Quản trị của ${accountLabel}.`
                                        );
                                      },
                                    });
                                  } else {
                                    setPendingConfirm({
                                      title: 'Cấp quyền Quản trị viên (Admin)?',
                                      description: `Tài khoản ${accountLabel} sẽ có toàn quyền quản trị dữ liệu và phân quyền trên Đinh Xuân Tộc Phả.`,
                                      confirmLabel: 'Xác nhận cấp Admin',
                                      tone: 'warning',
                                      execute: async () => {
                                        await onToggleAdminGrant(row.uid!, row.email, true);
                                        onStatusMessage(
                                          `Đã cấp quyền Quản trị (Admin) cho ${accountLabel}.`
                                        );
                                      },
                                    });
                                  }
                                }}
                                className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                                  row.hasAdminDoc
                                    ? 'border border-rose-200 text-rose-800 hover:bg-rose-50'
                                    : 'bg-emerald-900 text-white hover:bg-emerald-800'
                                }`}
                              >
                                {row.hasAdminDoc ? 'Hạ Admin' : 'Cấp Admin'}
                              </button>
                            )}

                            {row.roleBinding && !row.isBootstrapAdmin && (
                              <button
                                type="button"
                                disabled={busy}
                                aria-label={`Xóa bản ghi phân quyền ${accountLabel}`}
                                onClick={() =>
                                  setPendingConfirm({
                                    title: 'Xóa bản ghi phân quyền?',
                                    description: `Xóa cấu hình phân quyền của ${accountLabel} khỏi danh bạ phân quyền (/roleBindings). Thao tác này không xóa hồ sơ gia phả.`,
                                    confirmLabel: 'Xóa phân quyền',
                                    tone: 'danger',
                                    execute: async () => {
                                      await onDeleteRoleBinding(row.roleBinding!.id);
                                      onStatusMessage(
                                        `Đã xóa cấu hình phân quyền của ${accountLabel}.`
                                      );
                                    },
                                  })
                                }
                                className="p-1.5 rounded-md text-stone-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bootstrap Protection Footer */}
      <p className="text-[11px] text-stone-600 leading-relaxed">
        <strong>Tài khoản Quản trị gốc được bảo vệ bởi Firestore Security Rules:</strong>{' '}
        <span className="font-mono text-emerald-950">{PRIMARY_OWNER_EMAIL}</span> (chủ sở hữu cá
        nhân) và <span className="font-mono text-emerald-950">{BOOTSTRAP_ADMIN_EMAIL}</span> (tài
        khoản khởi tạo).
        {!isAdmin && canManage && (
          <span className="text-amber-900 font-medium">
            {' '}
            Vai trò Quản lý (Manager) được xem danh sách và phê duyệt xác thực, riêng việc cấp/hạ
            vai trò thuộc quyền Admin.
          </span>
        )}
      </p>

      {/* Modal: Add / Edit Role Binding */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-stone-950/50 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rbac-editor-modal-title"
          data-testid="rbac-editor-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) {
              setModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-2xl rounded-2xl bg-[#FAF8F4] border border-[#DCD6CA] shadow-2xl overflow-hidden my-auto">
            <div className="bg-emerald-950 text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <h4 id="rbac-editor-modal-title" className="font-serif text-base font-semibold">
                  {isEditingExisting
                    ? 'Cập nhật phân quyền & định danh tài khoản'
                    : 'Cấp quyền & Định danh tài khoản mới'}
                </h4>
                <p className="text-[11px] text-emerald-100/80">
                  Hỗ trợ đăng nhập bằng Gmail hoặc Số điện thoại (Mã PIN 6 số) cho cô/bác lớn tuổi
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModalOpen(false)}
                aria-label="Đóng hộp thoại phân quyền"
                className="min-h-[36px] min-w-[36px] rounded-full text-emerald-100 hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 font-medium flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Account Type Switcher when creating */}
              {!isEditingExisting && (
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#EFECE4] border border-[#E2DDD1]">
                  <button
                    type="button"
                    onClick={() => {
                      setIdMode('gmail');
                      setFormError(null);
                    }}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      idMode === 'gmail'
                        ? 'bg-emerald-900 text-white shadow-sm'
                        : 'text-stone-700 hover:bg-white/70'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Tài khoản Gmail (+ SĐT)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIdMode('phone_only');
                      setFormError(null);
                    }}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      idMode === 'phone_only'
                        ? 'bg-emerald-900 text-white shadow-sm'
                        : 'text-stone-700 hover:bg-white/70'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Chỉ dùng SĐT (Không có Gmail)</span>
                  </button>
                </div>
              )}

              {editingIsBootstrap && (
                <div className="rounded-xl border border-emerald-900/20 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
                  Đây là <strong>Tài khoản Quản trị gốc</strong>: vai trò Quản trị viên (Admin) và
                  trạng thái Hiệu lực được khóa cố định theo Firestore Security Rules; anh vẫn có
                  thể cập nhật SĐT, hồ sơ định danh và ghi chú.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                {idMode === 'gmail' ? (
                  <div className="sm:col-span-6 space-y-1">
                    <label className="text-[11px] font-semibold text-stone-700">
                      Địa chỉ Gmail * {isEditingExisting && '(Cố định khi sửa)'}
                    </label>
                    <input
                      type="email"
                      required
                      disabled={isEditingExisting}
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      placeholder="vd: thanhvien@gmail.com"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white disabled:bg-stone-100 disabled:text-stone-500 text-xs text-stone-900 font-mono"
                    />
                  </div>
                ) : (
                  <div className="sm:col-span-6 space-y-1">
                    <label className="text-[11px] font-semibold text-stone-700">
                      Số điện thoại đăng nhập (Mã PIN 6 số) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      placeholder="vd: 0944 274 008"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-amber-900/35 bg-white text-xs text-stone-900 font-mono"
                    />
                  </div>
                )}

                {idMode === 'gmail' ? (
                  <div className="sm:col-span-6 space-y-1">
                    <label className="text-[11px] font-semibold text-stone-700">
                      Số điện thoại (tùy chọn — giúp đăng nhập cả bằng SĐT)
                    </label>
                    <input
                      type="tel"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      placeholder="vd: 0944 274 008"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900 font-mono"
                    />
                  </div>
                ) : (
                  <div className="sm:col-span-6 space-y-1">
                    <label className="text-[11px] font-semibold text-stone-700">
                      Hình thức xác thực
                    </label>
                    <div className="min-h-[40px] px-3 rounded-lg border border-amber-900/20 bg-amber-50/70 text-[11px] text-amber-950 flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 shrink-0" />
                      <span>Cô/bác đăng nhập bằng SĐT + Mã PIN 6 số, miễn phí &amp; không cần Gmail</span>
                    </div>
                  </div>
                )}

                <div className="sm:col-span-6 space-y-1">
                  <label className="text-[11px] font-semibold text-stone-700">Tên hiển thị</label>
                  <input
                    type="text"
                    value={formDisplayName}
                    onChange={(e) => setFormDisplayName(e.target.value)}
                    placeholder="Họ và tên thành viên"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[11px] font-semibold text-stone-700">Vai trò 4 cấp</label>
                  <select
                    value={editingIsBootstrap ? 'admin' : formRole}
                    disabled={editingIsBootstrap}
                    onChange={(e) => setFormRole(e.target.value as LegacyRoleCode)}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white disabled:bg-stone-100 text-xs text-stone-900"
                  >
                    <option value="admin">Cấp 4: Quản trị viên (Admin)</option>
                    <option value="manager">Cấp 3: Quản lý (Manager)</option>
                    <option value="verified_member">Cấp 2: Người dùng (Xác thực)</option>
                    <option value="viewer">Cấp 1: Khách (Guest)</option>
                  </select>
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[11px] font-semibold text-stone-700">Trạng thái</label>
                  <select
                    value={editingIsBootstrap ? 'active' : formStatus}
                    disabled={editingIsBootstrap}
                    onChange={(e) => setFormStatus(e.target.value as 'active' | 'revoked')}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white disabled:bg-stone-100 text-xs text-stone-900"
                  >
                    <option value="active">Đang hiệu lực</option>
                    <option value="revoked">Thu hồi</option>
                  </select>
                </div>

                {/* Searchable Diacritic-Insensitive Member Picker */}
                <div className="sm:col-span-12 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-stone-700">
                      Gắn định danh hồ sơ Gia phả (tự động điền tên/chi/SĐT còn trống)
                    </label>
                    {formMemberId && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormMemberId('');
                          setMemberSearch('');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 hover:underline cursor-pointer"
                      >
                        <UserX className="w-3 h-3" />
                        <span>Bỏ gắn hồ sơ</span>
                      </button>
                    )}
                  </div>

                  {selectedMemberObj && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-900/20 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserCheck className="w-4 h-4 text-emerald-800 shrink-0" />
                        <span className="font-semibold text-emerald-950 truncate">
                          Đời {selectedMemberObj.generation} · {selectedMemberObj.fullName}
                        </span>
                        <span className="font-mono text-[11px] text-emerald-800 shrink-0">
                          ({selectedMemberObj.id})
                        </span>
                      </div>
                      {selectedMemberObj.birthYear && (
                        <span className="text-[11px] text-stone-600 shrink-0">
                          SN {selectedMemberObj.birthYear}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={memberSearch}
                      onFocus={() => setMemberPickerOpen(true)}
                      onChange={(e) => {
                        setMemberSearch(e.target.value);
                        setMemberPickerOpen(true);
                      }}
                      placeholder="Gõ tên không dấu, mã hồ sơ (vd: dinh xuan thai, DX-05-001, doi 14)..."
                      data-testid="rbac-member-picker-input"
                      className="w-full min-h-[38px] pl-8 pr-8 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    />
                    {memberSearch && (
                      <button
                        type="button"
                        onClick={() => setMemberSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {memberPickerOpen && (
                      <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-[#D8D1C4] bg-white shadow-lg divide-y divide-[#F2EFE8]">
                        {memberPickerResults.length === 0 ? (
                          <div className="px-3 py-2.5 text-xs text-stone-500">
                            Không tìm thấy thành viên nào khớp &ldquo;{memberSearch}&rdquo;.
                          </div>
                        ) : (
                          memberPickerResults.map((m) => {
                            const isPicked = m.id === formMemberId;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => handlePickMember(m)}
                                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-emerald-50 cursor-pointer ${
                                  isPicked ? 'bg-emerald-50/80 font-semibold text-emerald-950' : ''
                                }`}
                              >
                                <span className="truncate">
                                  Đời {m.generation} · <strong>{m.fullName}</strong>
                                  {m.branch ? ` · ${m.branch}` : ''}
                                  {m.birthYear ? ` (${m.birthYear})` : ''}
                                </span>
                                <span className="font-mono text-[10px] text-stone-500 shrink-0">
                                  {m.id}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {duplicateMemberAccount && (
                    <div
                      role="alert"
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950 flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Cảnh báo trùng hồ sơ:</strong> Hồ sơ{' '}
                        <span className="font-mono">{formMemberId}</span> hiện đã gắn cho tài khoản{' '}
                        <strong>
                          {isSyntheticPhoneEmail(duplicateMemberAccount.email)
                            ? formatVietnamPhoneDisplay(duplicateMemberAccount.phone)
                            : duplicateMemberAccount.email}
                        </strong>
                        . Vẫn có thể lưu nếu cô/bác dùng đồng thời cả SĐT và Gmail.
                      </span>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[11px] font-semibold text-stone-700">
                    Phạm vi Chi / Nhánh
                  </label>
                  <input
                    type="text"
                    value={formBranchScope}
                    onChange={(e) => setFormBranchScope(e.target.value)}
                    placeholder="vd: Toàn dòng họ / Chi Trưởng"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  />
                </div>

                <div className="sm:col-span-7 space-y-1">
                  <label className="text-[11px] font-semibold text-stone-700">
                    Ghi chú phân quyền
                  </label>
                  <input
                    type="text"
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    placeholder="Ghi chú chức trách hoặc nguồn chuyển đổi từ GAS..."
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6E1D6]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={busy || !isAdmin}
                  className="min-h-[40px] px-5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? 'Đang lưu...'
                    : isEditingExisting
                      ? 'Lưu cập nhật phân quyền'
                      : 'Tạo phân quyền'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Confirmation Modal (zero window.confirm) */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-stone-950/55 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="rbac-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setPendingConfirm(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#DCD6CA] shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  pendingConfirm.tone === 'danger'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 id="rbac-confirm-title" className="font-serif text-base font-semibold text-stone-900">
                  {pendingConfirm.title}
                </h4>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingConfirm(null)}
                className="min-h-[38px] px-4 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runConfirmedAction()}
                className={`min-h-[38px] px-4 rounded-lg text-white text-xs font-semibold disabled:opacity-50 cursor-pointer ${
                  pendingConfirm.tone === 'danger'
                    ? 'bg-rose-700 hover:bg-rose-800'
                    : 'bg-emerald-900 hover:bg-emerald-800'
                }`}
              >
                {busy ? 'Đang xử lý...' : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
