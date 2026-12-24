import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Download,
  GraduationCap,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ClanFundCategory,
  ClanFundTransaction,
  Member,
  ScholarshipAward,
  ScholarshipLevel,
} from '../types/genealogy';
import {
  FUND_CATEGORY_LABELS,
  SCHOLARSHIP_LEVEL_LABELS,
  formatVnd,
  summarizeClanFunds,
} from '../utils/v54Tools';

interface ClanFundsViewProps {
  transactions: ClanFundTransaction[];
  awards: ScholarshipAward[];
  members: Member[];
  canManage: boolean;
  onSaveTransaction: (tx: ClanFundTransaction) => Promise<void>;
  onDeleteTransaction: (txId: string) => Promise<void>;
  onSaveAward: (award: ScholarshipAward) => Promise<void>;
  onDeleteAward: (awardId: string) => Promise<void>;
  onSelectProfile: (memberId: string) => void;
}

export const ClanFundsView: React.FC<ClanFundsViewProps> = ({
  transactions,
  awards,
  members,
  canManage,
  onSaveTransaction,
  onDeleteTransaction,
  onSaveAward,
  onDeleteAward,
  onSelectProfile,
}) => {
  const [subTab, setSubTab] = useState<'ledger' | 'scholarships'>('ledger');
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<ClanFundCategory | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal states
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<ClanFundTransaction | null>(null);
  const [awardModalOpen, setAwardModalOpen] = useState(false);
  const [editingAward, setEditingAward] = useState<ScholarshipAward | null>(null);
  const [saving, setSaving] = useState(false);

  // Transaction form state
  const [txType, setTxType] = useState<'income' | 'expense'>('income');
  const [txCategory, setTxCategory] = useState<ClanFundCategory>('cong_duc');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txTitle, setTxTitle] = useState('');
  const [txContributor, setTxContributor] = useState('');
  const [txMemberId, setTxMemberId] = useState('');
  const [txNote, setTxNote] = useState('');

  // Scholarship form state
  const [awStudentName, setAwStudentName] = useState('');
  const [awMemberId, setAwMemberId] = useState('');
  const [awYear, setAwYear] = useState(String(new Date().getFullYear()));
  const [awLevel, setAwLevel] = useState<ScholarshipLevel>('dai_hoc');
  const [awAchievement, setAwAchievement] = useState('');
  const [awReward, setAwReward] = useState('1000000');
  const [awSchool, setAwSchool] = useState('');
  const [awNote, setAwNote] = useState('');

  const summary = useMemo(
    () => summarizeClanFunds(transactions, awards, yearFilter),
    [transactions, awards, yearFilter]
  );

  const memberNameById = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const filteredTx = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (yearFilter !== 'all' && Number((t.date || '').slice(0, 4)) !== yearFilter) return false;
        if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          (t.contributorName ?? '').toLowerCase().includes(q) ||
          (t.note ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, yearFilter, categoryFilter, searchTerm]);

  const filteredAwards = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return awards
      .filter((a) => {
        if (yearFilter !== 'all' && a.year !== yearFilter) return false;
        if (!q) return true;
        return (
          a.studentName.toLowerCase().includes(q) ||
          a.achievement.toLowerCase().includes(q) ||
          (a.school ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.year - a.year || b.rewardAmount - a.rewardAmount);
  }, [awards, yearFilter, searchTerm]);

  const openNewTxModal = () => {
    setEditingTx(null);
    setTxType('income');
    setTxCategory('cong_duc');
    setTxAmount('');
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxTitle('');
    setTxContributor('');
    setTxMemberId('');
    setTxNote('');
    setTxModalOpen(true);
  };

  const openEditTxModal = (tx: ClanFundTransaction) => {
    setEditingTx(tx);
    setTxType(tx.type);
    setTxCategory(tx.category);
    setTxAmount(String(tx.amount));
    setTxDate(tx.date);
    setTxTitle(tx.title);
    setTxContributor(tx.contributorName ?? '');
    setTxMemberId(tx.memberId ?? '');
    setTxNote(tx.note ?? '');
    setTxModalOpen(true);
  };

  const handleSubmitTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(txAmount.replace(/[^\d]/g, ''));
    if (!txTitle.trim() || !Number.isFinite(numAmount) || numAmount < 0) return;

    setSaving(true);
    try {
      const linked = txMemberId ? memberNameById.get(txMemberId) : undefined;
      await onSaveTransaction({
        id: editingTx?.id ?? `QUY_${Date.now()}`,
        type: txType,
        category: txCategory,
        amount: numAmount,
        date: txDate || new Date().toISOString().slice(0, 10),
        title: txTitle.trim(),
        contributorName: txContributor.trim() || linked?.fullName || undefined,
        memberId: txMemberId || undefined,
        note: txNote.trim() || undefined,
        visibility: 'public',
      });
      setTxModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openNewAwardModal = () => {
    setEditingAward(null);
    setAwStudentName('');
    setAwMemberId('');
    setAwYear(String(new Date().getFullYear()));
    setAwLevel('dai_hoc');
    setAwAchievement('');
    setAwReward('1000000');
    setAwSchool('');
    setAwNote('');
    setAwardModalOpen(true);
  };

  const handleSubmitAward = async (e: React.FormEvent) => {
    e.preventDefault();
    const linked = awMemberId ? memberNameById.get(awMemberId) : undefined;
    const studentName = awStudentName.trim() || linked?.fullName || '';
    if (!studentName || !awAchievement.trim()) return;

    setSaving(true);
    try {
      await onSaveAward({
        id: editingAward?.id ?? `KH_${Date.now()}`,
        memberId: awMemberId || undefined,
        studentName,
        year: Math.min(2100, Math.max(1950, Number(awYear) || new Date().getFullYear())),
        level: awLevel,
        achievement: awAchievement.trim(),
        rewardAmount: Math.max(0, Number(awReward.replace(/[^\d]/g, '')) || 0),
        school: awSchool.trim() || undefined,
        note: awNote.trim() || undefined,
        visibility: 'public',
      });
      setAwardModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Ngày', 'Loại', 'Khoản mục', 'Nội dung', 'Người đóng góp / Nhận', 'Số tiền (VND)', 'Ghi chú'];
    const rows = filteredTx.map((t) => [
      t.date,
      t.type === 'income' ? 'Thu' : 'Chi',
      FUND_CATEGORY_LABELS[t.category],
      t.title,
      t.contributorName ?? '',
      String(t.type === 'income' ? t.amount : -t.amount),
      t.note ?? '',
    ]);
    const csv =
      '\uFEFF' +
      [header, ...rows]
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SO_QUY_DINH_XUAN_${yearFilter === 'all' ? 'TAT_CA' : yearFilter}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#E7E2D8]">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-900">
            Minh bạch tài chính &amp; Ươm mầm hiếu học
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 tracking-tight">
            Quỹ Công đức &amp; Khuyến học dòng họ
          </h1>
          <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
            Công khai minh bạch các khoản thu công đức, chi tu bổ từ đường – mộ phần và vinh danh con cháu đạt thành tích học tập xuất sắc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={yearFilter}
            onChange={(e) =>
              setYearFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            aria-label="Lọc theo năm"
            className="min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-xs font-medium text-stone-800 cursor-pointer"
          >
            <option value="all">Tất cả các năm</option>
            {summary.years.map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#DCD6CA] bg-white text-xs font-medium text-stone-700 hover:bg-[#FAF8F4] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Xuất CSV</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={subTab === 'ledger' ? openNewTxModal : openNewAwardModal}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{subTab === 'ledger' ? 'Ghi khoản Thu / Chi' : 'Thêm Khen thưởng'}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white border border-[#E7E2D8] p-4 space-y-1">
          <p className="text-xs text-stone-500">Tổng thu công đức</p>
          <p className="font-mono text-xl sm:text-2xl font-semibold text-emerald-900 tabular-nums">
            {formatVnd(summary.totalIncome)}
          </p>
          <p className="text-[11px] text-stone-400">
            {yearFilter === 'all' ? 'Tích lũy toàn kỳ' : `Trong năm ${yearFilter}`}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E7E2D8] p-4 space-y-1">
          <p className="text-xs text-stone-500">Tổng chi sinh hoạt &amp; tu bổ</p>
          <p className="font-mono text-xl sm:text-2xl font-semibold text-rose-800 tabular-nums">
            {formatVnd(summary.totalExpense)}
          </p>
          <p className="text-[11px] text-stone-400">Từ đường, giỗ tổ, khuyến học</p>
        </div>

        <div className="rounded-2xl bg-white border border-emerald-900/25 p-4 space-y-1">
          <p className="text-xs text-stone-500">Số dư tồn quỹ hiện tại</p>
          <p className="font-mono text-xl sm:text-2xl font-semibold text-stone-950 tabular-nums">
            {formatVnd(summary.balance)}
          </p>
          <p className="text-[11px] text-emerald-900">Minh bạch đối chiếu công khai</p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E7E2D8] p-4 space-y-1">
          <p className="text-xs text-stone-500">Đã trao thưởng Khuyến học</p>
          <p className="font-mono text-xl sm:text-2xl font-semibold text-amber-800 tabular-nums">
            {formatVnd(summary.scholarshipTotal)}
          </p>
          <p className="text-[11px] text-stone-400 tabular-nums">
            {filteredAwards.length} lượt tuyên dương con cháu
          </p>
        </div>
      </div>

      {/* Sub-tab & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8] self-start">
          <button
            type="button"
            onClick={() => setSubTab('ledger')}
            className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
              subTab === 'ledger'
                ? 'bg-white text-emerald-950 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Wallet className="w-4 h-4" aria-hidden="true" />
            <span>Sổ Thu – Chi ({filteredTx.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('scholarships')}
            className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
              subTab === 'scholarships'
                ? 'bg-white text-emerald-950 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <GraduationCap className="w-4 h-4" aria-hidden="true" />
            <span>Bảng vàng Khuyến học ({filteredAwards.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'ledger' && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ClanFundCategory | 'all')}
              aria-label="Lọc theo khoản mục"
              className="min-h-[38px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-xs text-stone-700 cursor-pointer"
            >
              <option value="all">Mọi khoản mục</option>
              {(Object.keys(FUND_CATEGORY_LABELS) as ClanFundCategory[]).map((k) => (
                <option key={k} value={k}>
                  {FUND_CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
          )}
          <div className="relative flex-1 sm:w-64">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                subTab === 'ledger'
                  ? 'Tìm khoản thu chi, người đóng góp...'
                  : 'Tìm tên cháu, trường, thành tích...'
              }
              className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[#DCD6CA] bg-white text-xs text-stone-900 focus:outline-none focus:border-emerald-900"
            />
          </div>
        </div>
      </div>

      {/* TAB 1: LEDGER TABLE */}
      {subTab === 'ledger' && (
        <div className="rounded-2xl bg-white border border-[#E7E2D8] overflow-hidden">
          {filteredTx.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Wallet className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
              <p className="font-serif text-base font-semibold text-stone-800">
                Chưa có giao dịch nào phù hợp bộ lọc
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFECE4] bg-[#FAF8F4] text-[11px] font-semibold text-stone-500">
                    <th className="py-3 px-4">Ngày</th>
                    <th className="py-3 px-4">Nội dung &amp; Khoản mục</th>
                    <th className="py-3 px-4">Người đóng góp / Đơn vị</th>
                    <th className="py-3 px-4 text-right">Số tiền</th>
                    {canManage && <th className="py-3 px-4 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4] text-sm">
                  {filteredTx.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs text-stone-600 whitespace-nowrap tabular-nums">
                        {tx.date}
                      </td>
                      <td className="py-3.5 px-4 min-w-[220px]">
                        <p className="font-medium text-stone-900">{tx.title}</p>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {FUND_CATEGORY_LABELS[tx.category]}
                          {tx.note ? ` · ${tx.note}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-stone-700">
                        {tx.memberId && memberNameById.has(tx.memberId) ? (
                          <button
                            type="button"
                            onClick={() => onSelectProfile(tx.memberId!)}
                            className="font-medium text-emerald-900 hover:underline cursor-pointer"
                          >
                            {tx.contributorName || memberNameById.get(tx.memberId)?.fullName}
                          </button>
                        ) : (
                          <span>{tx.contributorName || '—'}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono font-semibold tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            tx.type === 'income' ? 'text-emerald-800' : 'text-rose-800'
                          }`}
                        >
                          {tx.type === 'income' ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {tx.type === 'income' ? '+' : '-'}
                          {formatVnd(tx.amount)}
                        </span>
                      </td>
                      {canManage && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditTxModal(tx)}
                              className="px-2.5 py-1 rounded-lg border border-[#DCD6CA] text-xs text-stone-700 hover:bg-[#FAF8F4] cursor-pointer"
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteTransaction(tx.id)}
                              aria-label="Xóa giao dịch"
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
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
      )}

      {/* TAB 2: SCHOLARSHIP HONOR BOARD */}
      {subTab === 'scholarships' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAwards.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl bg-white border border-[#E7E2D8] p-10 text-center space-y-2">
              <Award className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
              <p className="font-serif text-base font-semibold text-stone-800">
                Chưa có danh sách khen thưởng nào
              </p>
            </div>
          ) : (
            filteredAwards.map((aw) => {
              const linkedMember = aw.memberId ? memberNameById.get(aw.memberId) : undefined;
              return (
                <article
                  key={aw.id}
                  className="rounded-2xl bg-white border border-[#E7E2D8] p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-amber-800 font-medium">
                          Năm {aw.year} · {SCHOLARSHIP_LEVEL_LABELS[aw.level]}
                        </p>
                        {linkedMember ? (
                          <button
                            type="button"
                            onClick={() => onSelectProfile(linkedMember.id)}
                            className="font-serif text-lg font-semibold text-emerald-950 hover:underline text-left cursor-pointer mt-0.5"
                          >
                            {aw.studentName}
                          </button>
                        ) : (
                          <h3 className="font-serif text-lg font-semibold text-stone-900 mt-0.5">
                            {aw.studentName}
                          </h3>
                        )}
                      </div>
                      <span className="font-mono text-sm font-semibold text-emerald-900 tabular-nums shrink-0">
                        {formatVnd(aw.rewardAmount)}
                      </span>
                    </div>

                    <p className="text-sm text-stone-800 leading-relaxed">{aw.achievement}</p>
                    <p className="text-xs text-stone-500">
                      {[
                        aw.school,
                        linkedMember ? `Đời thứ ${linkedMember.generation}` : '',
                        aw.note,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>

                  {canManage && (
                    <div className="pt-2 border-t border-[#EFECE4] flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void onDeleteAward(aw.id)}
                        className="text-xs text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Xóa mục này</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* MODAL: ADD / EDIT TRANSACTION */}
      {txModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setTxModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitTx}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E7E2D8] p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#EFECE4]">
              <h2 className="font-serif text-lg font-semibold text-stone-900">
                {editingTx ? 'Sửa khoản Thu / Chi' : 'Ghi nhận khoản Thu / Chi mới'}
              </h2>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Loại giao dịch</label>
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as 'income' | 'expense')}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                >
                  <option value="income">Khoản Thu (+)</option>
                  <option value="expense">Khoản Chi (-)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Khoản mục</label>
                <select
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value as ClanFundCategory)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                >
                  {(Object.keys(FUND_CATEGORY_LABELS) as ClanFundCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {FUND_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Số tiền (VNĐ) *</label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="1000000"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Ngày ghi nhận *</label>
                <input
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Nội dung khoản thu / chi *</label>
              <input
                type="text"
                required
                maxLength={160}
                value={txTitle}
                onChange={(e) => setTxTitle(e.target.value)}
                placeholder="Ví dụ: Công đức giỗ Tổ năm 2026"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">
                  Tên người đóng góp / nhận
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={txContributor}
                  onChange={(e) => setTxContributor(e.target.value)}
                  placeholder="Nhập tên hoặc chọn hồ sơ bên cạnh"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">
                  Gắn hồ sơ thành viên (tùy chọn)
                </label>
                <select
                  value={txMemberId}
                  onChange={(e) => setTxMemberId(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                >
                  <option value="">-- Không gắn hồ sơ --</option>
                  {members.slice(0, 400).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} (Đời {m.generation})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Ghi chú thêm</label>
              <textarea
                rows={2}
                maxLength={500}
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                className="w-full p-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[#DCD6CA] text-xs font-medium text-stone-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu vào Sổ quỹ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD SCHOLARSHIP AWARD */}
      {awardModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setAwardModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitAward}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E7E2D8] p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#EFECE4]">
              <h2 className="font-serif text-lg font-semibold text-stone-900">
                Vinh danh Khuyến học mới
              </h2>
              <button
                type="button"
                onClick={() => setAwardModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Họ tên con cháu *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={awStudentName}
                  onChange={(e) => setAwStudentName(e.target.value)}
                  placeholder="Ví dụ: Đinh Xuân Minh Khôi"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Gắn hồ sơ (tùy chọn)</label>
                <select
                  value={awMemberId}
                  onChange={(e) => {
                    setAwMemberId(e.target.value);
                    const found = memberNameById.get(e.target.value);
                    if (found && !awStudentName.trim()) setAwStudentName(found.fullName);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                >
                  <option value="">-- Chọn từ danh bạ --</option>
                  {members
                    .filter((m) => m.isLiving)
                    .slice(0, 400)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} (Đời {m.generation})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Năm học</label>
                <input
                  type="number"
                  min={1950}
                  max={2100}
                  value={awYear}
                  onChange={(e) => setAwYear(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm font-mono"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-xs font-medium text-stone-700">Cấp khen thưởng</label>
                <select
                  value={awLevel}
                  onChange={(e) => setAwLevel(e.target.value as ScholarshipLevel)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                >
                  {(Object.keys(SCHOLARSHIP_LEVEL_LABELS) as ScholarshipLevel[]).map((k) => (
                    <option key={k} value={k}>
                      {SCHOLARSHIP_LEVEL_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Thành tích đạt được *</label>
              <input
                type="text"
                required
                maxLength={240}
                value={awAchievement}
                onChange={(e) => setAwAchievement(e.target.value)}
                placeholder="Ví dụ: Đỗ Đại học Y Dược TP.HCM / Giải Nhất HSG cấp Tỉnh"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Mức thưởng (VNĐ)</label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={awReward}
                  onChange={(e) => setAwReward(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Trường học</label>
                <input
                  type="text"
                  maxLength={160}
                  value={awSchool}
                  onChange={(e) => setAwSchool(e.target.value)}
                  placeholder="Tên trường"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAwardModalOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[#DCD6CA] text-xs font-medium text-stone-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu vào Bảng vàng'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
