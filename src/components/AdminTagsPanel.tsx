import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Tag as TagIcon, Trash2, UserPlus } from 'lucide-react';
import type {
  ClanTag,
  LineageInfo,
  Member,
  TagAssignment,
  TagCategory,
  TagInheritance,
  TagInheritanceBase,
} from '../types/genealogy';
import { getMemberById } from '../utils/genealogy';
import { validateClanTagInput } from '../utils/phase3Tools';
import { sanitizeId } from '../utils/validation';

interface AdminTagsPanelProps {
  tags: ClanTag[];
  tagAssignments: TagAssignment[];
  members: Member[];
  lineageMap: Record<string, LineageInfo>;
  isAdmin: boolean;
  onSaveTag: (tag: ClanTag) => Promise<void>;
  onDeleteTag: (tagId: string) => Promise<void>;
  onSaveTagAssignment: (assignment: TagAssignment) => Promise<void>;
  onDeleteTagAssignment: (assignmentId: string) => Promise<void>;
  onNotify: (message: string) => void;
}

const COLOR_PRESETS = [
  '#065f46',
  '#92400e',
  '#1e40af',
  '#6b21a8',
  '#0f766e',
  '#9f1239',
  '#374151',
];

const CATEGORY_LABELS: Record<TagCategory, string> = {
  DONG_HO: 'Dòng họ gốc',
  CHI_NHANH: 'Chi / Nhánh',
  NHOM: 'Nhóm / Ban',
  KHAC: 'Phân loại khác',
};

function parseTwoAxisInheritance(mode: TagInheritance): {
  base: TagInheritanceBase;
  includeSpouse: boolean;
} {
  if (mode === 'hau_due_va_hon_phoi') return { base: 'hau_due', includeSpouse: true };
  if (mode.endsWith('_sp')) {
    return {
      base: mode.replace(/_sp$/, '') as TagInheritanceBase,
      includeSpouse: true,
    };
  }
  return { base: mode as TagInheritanceBase, includeSpouse: false };
}

function buildTwoAxisInheritance(
  base: TagInheritanceBase,
  includeSpouse: boolean
): TagInheritance {
  if (!includeSpouse) return base;
  if (base === 'hau_due') return 'hau_due_va_hon_phoi';
  return `${base}_sp` as TagInheritance;
}

function formatInheritanceLabel(mode: TagInheritance): string {
  const { base, includeSpouse } = parseTwoAxisInheritance(mode);
  const baseText: Record<TagInheritanceBase, string> = {
    khong: 'Chỉ cá nhân được gán',
    con: 'Con trực tiếp (1 đời)',
    phu_he: 'Phụ hệ (theo cha)',
    hau_due: 'Toàn bộ hậu duệ',
  };
  return includeSpouse ? `${baseText[base]} + Vợ/Chồng` : baseText[base];
}

export const AdminTagsPanel: React.FC<AdminTagsPanelProps> = ({
  tags,
  tagAssignments,
  members,
  lineageMap,
  isAdmin,
  onSaveTag,
  onDeleteTag,
  onSaveTagAssignment,
  onDeleteTagAssignment,
  onNotify,
}) => {
  const [selectedTagId, setSelectedTagId] = useState<string>(tags[0]?.id ?? '');
  const [showForm, setShowForm] = useState<'none' | 'create' | 'edit'>('none');
  const [editingTag, setEditingTag] = useState<ClanTag | null>(null);

  // Tag form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<TagCategory>('CHI_NHANH');
  const [color, setColor] = useState('#065f46');
  const [baseAxis, setBaseAxis] = useState<TagInheritanceBase>('hau_due');
  const [includeSpouse, setIncludeSpouse] = useState(true);
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDeleteTagId, setConfirmDeleteTagId] = useState<string | null>(null);

  // Assignment form state
  const [assignMemberId, setAssignMemberId] = useState<string>(members[0]?.id ?? '');
  const [assignExclude, setAssignExclude] = useState(false);

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members) {
      const info = lineageMap[m.id];
      if (!info) continue;
      if (info.dongHoId) {
        map.set(info.dongHoId, (map.get(info.dongHoId) ?? 0) + 1);
      }
      for (const ct of info.customTags) {
        map.set(ct.id, (map.get(ct.id) ?? 0) + 1);
      }
    }
    return map;
  }, [members, lineageMap]);

  const activeTag = tags.find((t) => t.id === selectedTagId) ?? tags[0] ?? null;

  const activeAssignments = useMemo(
    () =>
      activeTag
        ? tagAssignments.filter((a) => a.tagId === activeTag.id)
        : [],
    [tagAssignments, activeTag]
  );

  const openCreate = () => {
    setEditingTag(null);
    setName('');
    setCategory('CHI_NHANH');
    setColor('#065f46');
    setBaseAxis('hau_due');
    setIncludeSpouse(true);
    setDescription('');
    setErrors({});
    setShowForm('create');
  };

  const openEdit = (t: ClanTag) => {
    const parsed = parseTwoAxisInheritance(t.inheritance);
    setEditingTag(t);
    setName(t.name);
    setCategory(t.category);
    setColor(t.color || '#065f46');
    setBaseAxis(parsed.base);
    setIncludeSpouse(parsed.includeSpouse);
    setDescription(t.description ?? '');
    setErrors({});
    setShowForm('edit');
  };

  const handleSaveTagForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate: ClanTag = {
      id: editingTag
        ? editingTag.id
        : sanitizeId(`THE_${Date.now().toString(36).toUpperCase()}`),
      name: name.trim(),
      category,
      color: color.trim(),
      inheritance: buildTwoAxisInheritance(baseAxis, includeSpouse),
      autoAssign: editingTag?.autoAssign ?? false,
      description: description.trim() || undefined,
      order: editingTag ? editingTag.order : tags.length + 1,
      visibility: 'public',
    };
    const check = validateClanTagInput(candidate);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    setBusy(true);
    try {
      await onSaveTag(candidate);
      setSelectedTagId(candidate.id);
      setShowForm('none');
      onNotify(
        editingTag
          ? `Đã cập nhật thẻ "${candidate.name}" (bảng The).`
          : `Đã tạo thẻ mới "${candidate.name}" với quy tắc kế thừa 2 trục.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTag || !assignMemberId) return;
    setBusy(true);
    try {
      const next: TagAssignment = {
        id: sanitizeId(`GT_${activeTag.id}_${assignMemberId}`),
        memberId: assignMemberId,
        tagId: activeTag.id,
        exclude: assignExclude,
        assignedAt: new Date().toLocaleDateString('vi-VN'),
        visibility: 'public',
      };
      await onSaveTagAssignment(next);
      onNotify(
        assignExclude
          ? `Đã thêm ngoại lệ (LoaiTru) thẻ "${activeTag.name}" cho ${getMemberById(members, assignMemberId)?.fullName ?? assignMemberId}.`
          : `Đã gán gốc thẻ "${activeTag.name}" cho ${getMemberById(members, assignMemberId)?.fullName ?? assignMemberId}.`
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Strip */}
      <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-lg font-semibold text-stone-900">
            Quản lý Thẻ & Chi nhánh (Bảng The & GanThe · Kế thừa 2 trục)
          </h3>
          <p className="text-xs text-stone-600 mt-0.5">
            Cấu hình phạm vi huyết thống (Cá nhân / Con / Phụ hệ / Hậu duệ) kết hợp trục Vợ/Chồng và ngoại lệ loại trừ (LoaiTru).
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => (showForm === 'create' ? setShowForm('none') : openCreate())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tạo thẻ mới</span>
          </button>
        )}
      </section>

      {/* Create / Edit Tag Form */}
      {isAdmin && showForm !== 'none' && (
        <form
          onSubmit={handleSaveTagForm}
          className="bg-white border border-emerald-900/30 rounded-xl p-5 space-y-4"
        >
          <h4 className="font-serif text-base font-semibold text-stone-900">
            {showForm === 'edit' ? `Chỉnh sửa thẻ "${editingTag?.name}"` : 'Tạo thẻ phân loại mới'}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="tag-name" className="block text-xs font-medium text-stone-700">
                Tên thẻ (TenThe) *
              </label>
              <input
                id="tag-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Chi Tư — Nam Đàn"
                className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
              />
              {errors.name && <p className="text-xs text-red-700">{errors.name}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="tag-cat" className="block text-xs font-medium text-stone-700">
                Nhóm phân loại (Loai)
              </label>
              <select
                id="tag-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as TagCategory)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
              >
                <option value="CHI_NHANH">Chi / Nhánh</option>
                <option value="DONG_HO">Dòng họ gốc</option>
                <option value="NHOM">Nhóm / Ban liên lạc</option>
                <option value="KHAC">Phân loại khác</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="tag-axis" className="block text-xs font-medium text-stone-700">
                Trục 1: Phạm vi kế thừa huyết thống
              </label>
              <select
                id="tag-axis"
                value={baseAxis}
                onChange={(e) => setBaseAxis(e.target.value as TagInheritanceBase)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
              >
                <option value="khong">Không kế thừa (chỉ người được gán)</option>
                <option value="con">Con trực tiếp (1 đời)</option>
                <option value="phu_he">Phụ hệ (theo dòng cha)</option>
                <option value="hau_due">Toàn bộ hậu duệ (cả con trai & con gái)</option>
              </select>
            </div>

            <div className="space-y-1">
              <span className="block text-xs font-medium text-stone-700">
                Trục 2: Kế thừa qua Hôn phối
              </span>
              <label className="min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSpouse}
                  onChange={(e) => setIncludeSpouse(e.target.checked)}
                  className="w-4 h-4 accent-emerald-900"
                />
                <span>Tự động gắn cho Vợ / Chồng (hiển thị &quot;qua hôn phối&quot;)</span>
              </label>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <span className="block text-xs font-medium text-stone-700">Màu nhận diện (Mau)</span>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Chọn màu ${hex}`}
                    onClick={() => setColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      color.toLowerCase() === hex ? 'border-stone-900 scale-110' : 'border-white shadow-xs'
                    }`}
                  />
                ))}
                <input
                  type="text"
                  aria-label="Mã màu hex"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-24 min-h-[34px] px-2 rounded-lg border border-[#D8D1C4] font-mono text-xs"
                />
              </div>
              {errors.color && <p className="text-xs text-red-700">{errors.color}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label htmlFor="tag-desc" className="block text-xs font-medium text-stone-700">
                Mô tả chi tiết (MoTa)
              </label>
              <input
                id="tag-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú phạm vi áp dụng của thẻ..."
                className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm('none')}
              className="px-3.5 py-2 rounded-lg border border-[#D8D1C4] text-xs font-medium text-stone-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Đang lưu...' : 'Lưu định nghĩa Thẻ'}
            </button>
          </div>
        </form>
      )}

      {/* Split View: Tags List + Member Assignments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Defined Tags */}
        <section className="lg:col-span-6 bg-white border border-[#E6E1D6] rounded-xl p-4 space-y-2.5">
          <p className="text-xs font-semibold text-stone-500">
            Danh sách Thẻ đã định nghĩa ({tags.length})
          </p>
          <div className="space-y-2">
            {tags.map((t) => {
              const active = activeTag?.id === t.id;
              const effectiveCount = tagCounts.get(t.id) ?? 0;
              return (
                <div
                  key={t.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    active
                      ? 'border-emerald-900/45 bg-[#FAF8F4]'
                      : 'border-[#EFECE4] bg-white hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTagId(t.id);
                        setConfirmDeleteTagId(null);
                      }}
                      className="flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: t.color || '#065f46' }}
                          aria-hidden="true"
                        />
                        <span className="font-serif text-sm font-semibold text-stone-900">
                          {t.name}
                        </span>
                        <span className="text-[11px] font-mono text-stone-500">
                          ({effectiveCount} HS)
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 mt-1">
                        {CATEGORY_LABELS[t.category]} · {formatInheritanceLabel(t.inheritance)}
                      </p>
                    </button>

                    {isAdmin && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Sửa thẻ ${t.name}`}
                          onClick={() => openEdit(t)}
                          className="p-1.5 rounded-lg text-stone-500 hover:text-emerald-900 hover:bg-white cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {t.id !== 'THE0001' && (
                          confirmDeleteTagId === t.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteTag(t.id);
                                setConfirmDeleteTagId(null);
                                onNotify(`Đã xóa thẻ "${t.name}".`);
                              }}
                              className="px-2 py-1 rounded bg-red-700 text-white text-[11px] font-medium cursor-pointer"
                            >
                              Xóa
                            </button>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Xóa thẻ ${t.name}`}
                              onClick={() => setConfirmDeleteTagId(t.id)}
                              className="p-1.5 rounded-lg text-stone-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Root Assignments & Exclusions (GanThe) for Selected Tag */}
        <section className="lg:col-span-6 bg-white border border-[#E6E1D6] rounded-xl p-4 space-y-4">
          {activeTag ? (
            <>
              <div className="space-y-1 border-b border-[#EFECE4] pb-3">
                <div className="flex items-center gap-2">
                  <TagIcon className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                  <h4 className="font-serif text-base font-semibold text-stone-900">
                    Gán gốc & Ngoại lệ cho &quot;{activeTag.name}&quot;
                  </h4>
                </div>
                {activeTag.description && (
                  <p className="text-xs text-stone-600">{activeTag.description}</p>
                )}
              </div>

              {isAdmin && (
                <form onSubmit={handleAddAssignment} className="space-y-2.5 bg-[#FAF8F4] p-3 rounded-xl border border-[#E6E1D6]">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      aria-label="Chọn thành viên gán thẻ"
                      value={assignMemberId}
                      onChange={(e) => setAssignMemberId(e.target.value)}
                      className="flex-1 min-h-[38px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          Đời {m.generation} · {m.fullName} ({m.id})
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{assignExclude ? 'Loại trừ' : 'Gán gốc'}</span>
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignExclude}
                      onChange={(e) => setAssignExclude(e.target.checked)}
                      className="w-3.5 h-3.5 accent-amber-900"
                    />
                    <span>Đánh dấu là ngoại lệ loại trừ (LoaiTru = TRUE) khỏi kế thừa</span>
                  </label>
                </form>
              )}

              <div className="space-y-2">
                <p className="text-xs font-medium text-stone-500">
                  Các bản ghi GanThe trực tiếp ({activeAssignments.length})
                </p>
                {activeAssignments.length === 0 ? (
                  <p className="text-xs text-stone-500 py-3">
                    Chưa có thành viên nào được gán trực tiếp thẻ này.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#EFECE4]">
                    {activeAssignments.map((a) => {
                      const m = getMemberById(members, a.memberId);
                      return (
                        <li
                          key={a.id}
                          className="py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-stone-900 truncate">
                              {m ? `${m.fullName} (Đời ${m.generation})` : a.memberId}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {a.exclude ? 'Ngoại lệ loại trừ (LoaiTru)' : 'Gán gốc (kế thừa theo quy tắc thẻ)'}
                            </p>
                          </div>
                          {isAdmin && (
                            <button
                              type="button"
                              aria-label={`Gỡ gán thẻ khỏi ${m?.fullName ?? a.memberId}`}
                              onClick={async () => {
                                await onDeleteTagAssignment(a.id);
                                onNotify(`Đã gỡ bản ghi gán thẻ ${a.id}.`);
                              }}
                              className="p-1.5 rounded-lg text-stone-500 hover:text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {!isAdmin && (
                <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  Tài khoản hiện tại chỉ có quyền xem. Cần quyền Quản lý hoặc Quản trị viên để chỉnh sửa Thẻ &amp; Chi nhánh.
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-stone-500">Chọn một thẻ ở cột bên trái để xem chi tiết.</p>
          )}
        </section>
      </div>
    </div>
  );
};
