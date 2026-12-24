import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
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
  buildUnifiedAccountDirectory,
  filterUnifiedAccounts,
  isValidGmailOrEmail,
  LEGACY_ROLE_LABELS,
  makeRoleBindingDocId,
  normalizeEmail,
  normalizePhoneDigits,
  normalizeRoleTo4Tier,
  type UnifiedAccountRow,
} from '../utils/rbacTools';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_EMAILS,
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
  const [busy, setBusy] = useState(false);

  // Add / Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | undefined>(undefined);
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formRole, setFormRole] = useState<LegacyRoleCode>('verified_member');
  const [formMemberId, setFormMemberId] = useState('');
  const [formBranchScope, setFormBranchScope] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formStatus, setFormStatus] = useState<'active' | 'revoked'>('active');
  const [formError, setFormError] = useState<string | null>(null);

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => !m.isDeleted)
        .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi')),
    [members]
  );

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

  const filteredRows = useMemo(
    () => filterUnifiedAccounts(unifiedRows, search, roleFilter),
    [unifiedRows, search, roleFilter]
  );

  const stats = useMemo(() => {
    let admins = 0;
    let managers = 0;
    let verified = 0;
    let identified = 0;
    for (const r of unifiedRows) {
      if (r.status === 'revoked') continue;
      if (r.role4Tier === 'admin') admins++;
      else if (r.role4Tier === 'manager') managers++;
      else if (r.role4Tier === 'verified_member') verified++;
      if (r.memberId) identified++;
    }
    return { total: unifiedRows.length, admins, managers, verified, identified };
  }, [unifiedRows]);

  const resetForm = () => {
    setEditingId(null);
    setEditingUid(undefined);
    setFormEmail('');
    setFormPhone('');
    setFormDisplayName('');
    setFormRole('verified_member');
    setFormMemberId('');
    setFormBranchScope('');
    setFormNote('');
    setFormStatus('active');
    setFormError(null);
  };

  const handleLoadRowToForm = (row: UnifiedAccountRow) => {
    setEditingId(row.roleBinding?.id ?? makeRoleBindingDocId(row.email));
    setEditingUid(row.uid);
    setFormEmail(row.email);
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
    setFormBranchScope(row.branchScope ?? '');
    setFormNote(row.note ?? '');
    setFormStatus(row.status);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(formEmail);
    if (!isValidGmailOrEmail(cleanEmail)) {
      setFormError('Vui lòng nhập địa chỉ Gmail / Email hợp lệ (vd: ten@gmail.com).');
      return;
    }
    const cleanPhone = normalizePhoneDigits(formPhone);
    if (formPhone.trim() && (cleanPhone.length < 8 || cleanPhone.length > 15)) {
      setFormError('Số điện thoại không hợp lệ (cần 8–15 chữ số, vd: 0912345678).');
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      const binding: RoleBindingRecord = {
        id: editingId || makeRoleBindingDocId(cleanEmail),
        email: cleanEmail,
        phone: cleanPhone || undefined,
        displayName: formDisplayName.trim() || undefined,
        role: formRole,
        memberId: formMemberId || undefined,
        branchScope: formBranchScope.trim() || undefined,
        status: formStatus,
        note: formNote.trim() || undefined,
      };
      await onSaveRoleBinding(binding, editingUid);
      onStatusMessage(
        `Đã lưu phân quyền cho ${cleanEmail} (${LEGACY_ROLE_LABELS[formRole]})${
          formMemberId ? ` · Gắn hồ sơ ${formMemberId}` : ''
        }.`
      );
      resetForm();
    } catch {
      setFormError('Không thể lưu phân quyền lên Firestore. Kiểm tra kết nối và quyền Quản trị.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-5"
      data-testid="admin-accounts-rbac-panel"
    >
      {/* Header + 4-Tier Summary */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE4] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-900" aria-hidden="true" />
            <h3 className="font-serif text-lg font-semibold text-stone-900">
              Quản trị Phân quyền 4 cấp &amp; Danh bạ Tài khoản ({stats.total})
            </h3>
          </div>
          <p className="text-xs text-stone-600">
            Kế thừa đầy đủ hệ quản trị bản GAS: tra cứu theo Gmail &amp; Số điện thoại, phân 4 vai trò (Khách · Người dùng · Quản lý · Quản trị viên) và định danh hồ sơ gia phả.
          </p>
        </div>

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
          {isAdmin && onSyncGasAccounts && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await onSyncGasAccounts();
                  const totalChanges =
                    res.syncedBindings + res.updatedUsers + res.grantedRoles;
                  onStatusMessage(
                    totalChanges > 0
                      ? `Đã đồng bộ tài khoản GAS: +${res.syncedBindings} bản ghi phân quyền/SĐT, cập nhật ${res.updatedUsers} tài khoản đã đăng nhập, cấp ${res.grantedRoles} quyền.`
                      : 'Danh bạ tài khoản, số điện thoại và phân quyền đã đồng bộ đầy đủ với hồ sơ GAS.'
                  );
                } catch {
                  onStatusMessage(
                    'Không thể đồng bộ toàn bộ tài khoản GAS lên Firestore. Vui lòng kiểm tra kết nối.'
                  );
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-900/25 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Đồng bộ tài khoản &amp; SĐT từ GAS</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search by Gmail / Phone */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-8 relative">
          <Search
            className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo Gmail, số điện thoại, tên hiển thị, mã hồ sơ (vd: DX-04-001)..."
            data-testid="rbac-account-search"
            className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
          />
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

      {/* Unified Table */}
      <div className="border border-[#E6E1D6] rounded-xl overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="p-6 text-center text-xs text-stone-500">
            Không tìm thấy tài khoản nào khớp từ khóa &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F9F7F2] border-b border-[#E6E1D6] text-[11px] font-semibold text-stone-600">
                  <th className="py-2.5 px-3">Tài khoản / Gmail &amp; SĐT</th>
                  <th className="py-2.5 px-3">Vai trò 4 cấp</th>
                  <th className="py-2.5 px-3">Định danh hồ sơ Gia phả</th>
                  <th className="py-2.5 px-3">Trạng thái &amp; Nguồn</th>
                  {isAdmin && <th className="py-2.5 px-3 text-right">Thao tác phân quyền</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {filteredRows.map((row) => (
                  <tr
                    key={row.key}
                    className={`hover:bg-[#FCFBF8] transition-colors ${
                      row.status === 'revoked' ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="py-3 px-3 align-top">
                      <div className="font-semibold text-stone-900">{row.displayName}</div>
                      <div className="flex items-center gap-1 text-[11px] text-emerald-900 font-mono mt-0.5">
                        <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{row.email}</span>
                      </div>
                      {row.phone && (
                        <div className="flex items-center gap-1 text-[11px] text-stone-700 font-mono mt-0.5">
                          <Phone className="w-3 h-3 shrink-0 text-stone-400" aria-hidden="true" />
                          <span>{row.phone}</span>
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
                          <div className="font-mono text-[10px] text-stone-500">{row.memberId}</div>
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
                        <span className={row.status === 'active' ? 'text-emerald-900' : 'text-rose-800'}>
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
                            onClick={() => handleLoadRowToForm(row)}
                            className="px-2.5 py-1 rounded-md border border-[#D8D1C4] bg-white text-[11px] font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                          >
                            Sửa
                          </button>
                          {row.uid && !row.isBootstrapAdmin && !row.hasAdminDoc && onToggleManagerGrant && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  await onToggleManagerGrant(row.uid!, row.email, !row.hasManagerDoc);
                                  onStatusMessage(
                                    !row.hasManagerDoc
                                      ? `Đã cấp quyền Quản lý (Manager) cho ${row.email}.`
                                      : `Đã thu hồi quyền Quản lý của ${row.email}.`
                                  );
                                } finally {
                                  setBusy(false);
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
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  await onToggleAdminGrant(row.uid!, row.email, !row.hasAdminDoc);
                                  onStatusMessage(
                                    !row.hasAdminDoc
                                      ? `Đã cấp quyền Quản trị (Admin) cho ${row.email}.`
                                      : `Đã thu hồi quyền Quản trị của ${row.email}.`
                                  );
                                } finally {
                                  setBusy(false);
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
                              aria-label={`Xóa bản ghi phân quyền ${row.email}`}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  await onDeleteRoleBinding(row.roleBinding!.id);
                                  onStatusMessage(`Đã xóa cấu hình phân quyền của ${row.email}.`);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="p-1.5 rounded-md text-stone-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Role Binding Form (Admin strictly writes RBAC) */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E6E1D6] bg-[#FCFBF8] p-4 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-emerald-900" aria-hidden="true" />
            <h4 className="text-xs font-semibold text-stone-900 uppercase tracking-wider">
              {editingId
                ? `Cập nhật phân quyền & định danh: ${formEmail}`
                : 'Cấp quyền & Định danh tài khoản mới theo Gmail & Số điện thoại'}
            </h4>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-stone-500 hover:text-stone-800 cursor-pointer"
            >
              Hủy sửa
            </button>
          )}
        </div>

        {formError && (
          <p role="alert" className="text-xs text-rose-700 font-medium">
            {formError}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3 space-y-1">
            <label className="text-[11px] font-medium text-stone-600">Địa chỉ Gmail *</label>
            <input
              type="email"
              required
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              placeholder="vd: thanhvien@gmail.com"
              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
            />
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="text-[11px] font-medium text-stone-600">Số điện thoại</label>
            <input
              type="tel"
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
              placeholder="vd: 0912345678"
              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900 font-mono"
            />
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="text-[11px] font-medium text-stone-600">Tên hiển thị</label>
            <input
              type="text"
              value={formDisplayName}
              onChange={(e) => setFormDisplayName(e.target.value)}
              placeholder="Họ và tên thành viên"
              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
            />
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="text-[11px] font-medium text-stone-600">Vai trò 4 cấp</label>
            <select
              value={formRole}
              onChange={(e) => setFormRole(e.target.value as LegacyRoleCode)}
              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
            >
              <option value="admin">Cấp 4: Quản trị viên (Admin)</option>
              <option value="manager">Cấp 3: Quản lý (Manager)</option>
              <option value="verified_member">Cấp 2: Người dùng (Đã xác thực)</option>
              <option value="viewer">Cấp 1: Khách (Guest)</option>
            </select>
          </div>

          <div className="sm:col-span-5 space-y-1">
            <label className="text-[11px] font-medium text-stone-600">
              Gắn định danh hồ sơ Gia phả (để mở Trang Hồ sơ &amp; tìm theo Gmail)
            </label>
            <select
              value={formMemberId}
              onChange={(e) => setFormMemberId(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
            >
              <option value="">-- Chưa gắn hồ sơ cụ thể --</option>
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  Đời {m.generation} · {m.fullName} ({m.id})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="text-[11px] font-medium text-stone-600">Phạm vi Chi / Nhánh</label>
            <input
              type="text"
              value={formBranchScope}
              onChange={(e) => setFormBranchScope(e.target.value)}
              placeholder="vd: Toàn dòng họ / Chi Trưởng"
              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
            />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="text-[11px] font-medium text-stone-600">Trạng thái</label>
            <select
              value={formStatus}
              onChange={(e) => setFormStatus(e.target.value as 'active' | 'revoked')}
              className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
            >
              <option value="active">Hiệu lực</option>
              <option value="revoked">Thu hồi</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={busy || !isAdmin}
              title={!isAdmin ? 'Chỉ Quản trị viên (Admin) mới được cấp/thu hồi phân quyền' : undefined}
              className="w-full min-h-[38px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {editingId ? 'Lưu cập nhật' : 'Lưu phân quyền'}
            </button>
          </div>

          <div className="sm:col-span-12 space-y-1">
            <label className="text-[11px] font-medium text-stone-600">Ghi chú phân quyền</label>
            <input
              type="text"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder="Ghi chú chức trách trong Ban Liên lạc hoặc nguồn chuyển đổi từ bản GAS..."
              className="w-full min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
            />
          </div>
        </div>

        <p className="text-[11px] text-stone-600">
          <strong>Tài khoản Quản trị gốc được bảo vệ bởi Firestore Security Rules:</strong>{' '}
          <span className="font-mono text-emerald-950">{PRIMARY_OWNER_EMAIL}</span> (chủ sở hữu cá nhân) và{' '}
          <span className="font-mono text-emerald-950">{BOOTSTRAP_ADMIN_EMAIL}</span> (tài khoản khởi tạo).
          {!isAdmin && canManage && (
            <span className="text-amber-900 font-medium">
              {' '}Vai trò Quản lý (Manager) được xem danh sách và phê duyệt xác thực, riêng việc cấp/hạ vai trò thuộc quyền Admin.
            </span>
          )}
        </p>
      </form>
    </section>
  );
};
