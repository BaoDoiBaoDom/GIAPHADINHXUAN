import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  EyeOff,
  Inbox,
  Lock,
  MessageSquare,
  Pin,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  ClanMessage,
  ClanMessageStatus,
  InboxThread,
  InboxThreadStatus,
  Member,
  UserRoleTier,
} from '../types/genealogy';
import { checkGuestCooldown, markGuestPostTimestamp, sanitizeMessageText } from '../utils/v54Tools';

interface CommunityHubViewProps {
  messages: ClanMessage[];
  inboxThreads: InboxThread[];
  user: User | null;
  roleTier: UserRoleTier;
  verifiedMember?: Member;
  canManage: boolean;
  guestMessagingEnabled: boolean;
  onToggleGuestMessaging: (enabled: boolean) => Promise<void>;
  onPostMessage: (payload: {
    senderName: string;
    content: string;
    isPinned?: boolean;
  }) => Promise<void>;
  onModerateMessage: (
    messageId: string,
    patch: { status?: ClanMessageStatus; isPinned?: boolean }
  ) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onCreateInboxThread: (payload: {
    senderName: string;
    contactInfo?: string;
    subject: string;
    message: string;
  }) => Promise<void>;
  onReplyInboxThread: (threadId: string, replyText: string) => Promise<void>;
  onUpdateInboxStatus: (threadId: string, status: InboxThreadStatus) => Promise<void>;
  onDeleteInboxThread: (threadId: string) => Promise<void>;
  onSelectProfile: (memberId: string) => void;
  onSignIn: () => Promise<void>;
}

const INBOX_STATUS_LABELS: Record<InboxThreadStatus, { label: string; tone: string }> = {
  new: { label: 'Mới tiếp nhận', tone: 'text-amber-800 bg-amber-50 border-amber-200' },
  in_progress: { label: 'Đang xử lý', tone: 'text-sky-800 bg-sky-50 border-sky-200' },
  resolved: { label: 'Đã phản hồi', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
};

function formatTimeLabel(iso?: string): string {
  if (!iso) return 'Vừa xong';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Vừa xong';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CommunityHubView: React.FC<CommunityHubViewProps> = ({
  messages,
  inboxThreads,
  user,
  roleTier,
  verifiedMember,
  canManage,
  guestMessagingEnabled,
  onToggleGuestMessaging,
  onPostMessage,
  onModerateMessage,
  onDeleteMessage,
  onCreateInboxThread,
  onReplyInboxThread,
  onUpdateInboxStatus,
  onDeleteInboxThread,
  onSelectProfile,
  onSignIn,
}) => {
  const [channel, setChannel] = useState<'public' | 'inbox'>('public');
  const [publicFilter, setPublicFilter] = useState<'approved' | 'pending' | 'hidden'>('approved');

  // Public message composer
  const [guestName, setGuestName] = useState('');
  const [messageText, setMessageText] = useState('');
  const [pinNewMsg, setPinNewMsg] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgNotice, setMsgNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Private inbox composer
  const [inboxName, setInboxName] = useState('');
  const [inboxContact, setInboxContact] = useState('');
  const [inboxSubject, setInboxSubject] = useState('');
  const [inboxBody, setInboxBody] = useState('');
  const [sendingInbox, setSendingInbox] = useState(false);
  const [inboxNotice, setInboxNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Thread reply state
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [inboxFilter, setInboxFilter] = useState<'all' | InboxThreadStatus>('all');

  const isSignedIn = Boolean(user && user.emailVerified);
  const defaultMemberName =
    verifiedMember?.fullName || user?.displayName || user?.email?.split('@')[0] || '';

  const pendingCount = useMemo(
    () => messages.filter((m) => m.status === 'pending').length,
    [messages]
  );

  const newInboxCount = useMemo(
    () => inboxThreads.filter((t) => t.status === 'new').length,
    [inboxThreads]
  );

  const visibleMessages = useMemo(() => {
    const filtered = messages.filter((m) => {
      if (!canManage) {
        return m.status === 'approved' || (user && m.senderUid === user.uid);
      }
      return m.status === publicFilter;
    });
    return [...filtered].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
    });
  }, [messages, canManage, publicFilter, user]);

  const filteredThreads = useMemo(() => {
    const base =
      inboxFilter === 'all'
        ? inboxThreads
        : inboxThreads.filter((t) => t.status === inboxFilter);
    return [...base].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }, [inboxThreads, inboxFilter]);

  const handleSubmitPublicMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsgNotice(null);

    if (!isSignedIn && !guestMessagingEnabled) {
      setMsgNotice({
        tone: 'err',
        text: 'Ban Quản trị đang tạm khóa gửi lời nhắn công khai cho Khách. Vui lòng đăng nhập Google hoặc gửi vào Hộp thư riêng.',
      });
      return;
    }

    const senderName = isSignedIn ? defaultMemberName : sanitizeMessageText(guestName, 80);
    const content = sanitizeMessageText(messageText, 500);

    if (senderName.length < 2) {
      setMsgNotice({ tone: 'err', text: 'Vui lòng nhập họ tên hoặc danh xưng (tối thiểu 2 ký tự).' });
      return;
    }
    if (content.length < 2) {
      setMsgNotice({ tone: 'err', text: 'Vui lòng nhập nội dung lời nhắn.' });
      return;
    }

    if (!isSignedIn) {
      const cd = checkGuestCooldown('chat', 60_000);
      if (!cd.allowed) {
        setMsgNotice({
          tone: 'err',
          text: `Vui lòng đợi ${cd.waitSeconds} giây trước khi gửi lời nhắn tiếp theo.`,
        });
        return;
      }
    }

    setSendingMsg(true);
    try {
      await onPostMessage({
        senderName,
        content,
        isPinned: canManage && pinNewMsg,
      });
      if (!isSignedIn) markGuestPostTimestamp('chat');
      setMessageText('');
      setPinNewMsg(false);
      setMsgNotice({
        tone: 'ok',
        text: isSignedIn
          ? 'Đã đăng lời nhắn vào Phòng giao lưu dòng họ.'
          : 'Đã tiếp nhận lời nhắn của quý khách. Lời nhắn sẽ hiển thị công khai sau khi Quản lý/Admin duyệt.',
      });
    } catch (err) {
      setMsgNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Không thể gửi lời nhắn lúc này.',
      });
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitInbox = async (e: React.FormEvent) => {
    e.preventDefault();
    setInboxNotice(null);

    if (!isSignedIn && !guestMessagingEnabled) {
      setInboxNotice({
        tone: 'err',
        text: 'Hộp thư dành cho Khách đang tạm đóng. Vui lòng đăng nhập Google để nhắn trực tiếp Ban Quản trị.',
      });
      return;
    }

    const senderName = isSignedIn ? defaultMemberName : sanitizeMessageText(inboxName, 80);
    const subject = sanitizeMessageText(inboxSubject, 120);
    const message = sanitizeMessageText(inboxBody, 1000);
    const contactInfo = sanitizeMessageText(
      isSignedIn ? inboxContact || user?.email || '' : inboxContact,
      160
    );

    if (senderName.length < 2) {
      setInboxNotice({ tone: 'err', text: 'Vui lòng nhập họ tên người gửi.' });
      return;
    }
    if (subject.length < 2) {
      setInboxNotice({ tone: 'err', text: 'Vui lòng nhập tiêu đề ngắn gọn (vd: Bổ sung hồ sơ, Xác thực tài khoản).' });
      return;
    }
    if (message.length < 4) {
      setInboxNotice({ tone: 'err', text: 'Vui lòng nhập nội dung chi tiết cần trao đổi.' });
      return;
    }

    if (!isSignedIn) {
      const cd = checkGuestCooldown('inbox', 60_000);
      if (!cd.allowed) {
        setInboxNotice({
          tone: 'err',
          text: `Vui lòng đợi ${cd.waitSeconds} giây trước khi gửi thư tiếp theo.`,
        });
        return;
      }
    }

    setSendingInbox(true);
    try {
      await onCreateInboxThread({
        senderName,
        contactInfo: contactInfo || undefined,
        subject,
        message,
      });
      if (!isSignedIn) markGuestPostTimestamp('inbox');
      setInboxSubject('');
      setInboxBody('');
      setInboxNotice({
        tone: 'ok',
        text: isSignedIn
          ? 'Đã gửi tin nhắn riêng đến Quản lý & Admin. Anh/chị có thể theo dõi phản hồi 2 chiều ngay bên dưới.'
          : 'Đã gửi lời nhắn riêng an toàn tới Ban Quản trị (chỉ Quản lý & Admin mới xem được). Cảm ơn quý khách!',
      });
    } catch (err) {
      setInboxNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Không thể gửi tin nhắn lúc này.',
      });
    } finally {
      setSendingInbox(false);
    }
  };

  const handleSendReply = async (threadId: string) => {
    const clean = sanitizeMessageText(replyDraft, 500);
    if (clean.length < 2) return;
    setSendingReply(true);
    try {
      await onReplyInboxThread(threadId, clean);
      setReplyDraft('');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Archival Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#E7E2D8]">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-900">
            Cộng đồng &amp; Liên lạc dòng họ · {roleTier === 'guest' ? 'Chế độ Khách' : 'Đã đăng nhập'}
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 tracking-tight">
            Giao lưu &amp; Hộp thư Ban Quản trị
          </h1>
          <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
            Không gian lưu bút chung cho con cháu và quý khách gần xa, kèm hộp thư riêng tư gửi trực tiếp tới Quản lý và Quản trị viên dòng họ.
          </p>
        </div>

        {canManage && (
          <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-[#E7E2D8] text-xs font-medium text-stone-700 cursor-pointer shrink-0 self-start md:self-auto">
            <input
              type="checkbox"
              checked={guestMessagingEnabled}
              onChange={(e) => void onToggleGuestMessaging(e.target.checked)}
              className="w-4 h-4 accent-emerald-900 rounded cursor-pointer"
            />
            <span>Cho phép Khách gửi lời nhắn</span>
          </label>
        )}
      </div>

      {/* Primary Channel Switcher */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8]">
        <button
          type="button"
          onClick={() => setChannel('public')}
          className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            channel === 'public'
              ? 'bg-white text-emerald-950 shadow-sm'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>Phòng trò chuyện chung</span>
          {canManage && pendingCount > 0 && (
            <span className="font-mono text-[11px] font-semibold text-amber-800">
              · {pendingCount} chờ duyệt
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setChannel('inbox')}
          className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            channel === 'inbox'
              ? 'bg-white text-emerald-950 shadow-sm'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Inbox className="w-4 h-4" aria-hidden="true" />
          <span>Nhắn riêng Quản lý / Admin</span>
          {canManage && newInboxCount > 0 && (
            <span className="font-mono text-[11px] font-semibold text-rose-700">
              · {newInboxCount} mới
            </span>
          )}
        </button>
      </div>

      {/* CHANNEL 1: PUBLIC CLAN CHAT & GUESTBOOK */}
      {channel === 'public' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Composer */}
          <form
            onSubmit={handleSubmitPublicMessage}
            className="lg:col-span-4 rounded-2xl bg-white border border-[#E7E2D8] p-5 space-y-4 lg:sticky lg:top-20"
          >
            <div className="space-y-1">
              <h2 className="font-serif text-lg font-semibold text-stone-900">
                Viết lời nhắn gửi cả họ
              </h2>
              <p className="text-xs text-stone-500 leading-relaxed">
                {isSignedIn
                  ? `Đang gửi với tên ${defaultMemberName}${
                      verifiedMember?.generation ? ` · Đời thứ ${verifiedMember.generation}` : ''
                    } (hiển thị ngay).`
                  : 'Quý khách có thể để lại lời chào hoặc lời chúc. Lời nhắn của Khách sẽ được Ban Quản trị duyệt trước khi hiển thị công khai.'}
              </p>
            </div>

            {!isSignedIn && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-700">
                  Họ tên / Danh xưng của quý khách *
                </label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  maxLength={80}
                  placeholder="Ví dụ: Đinh Xuân Nam (cháu ông...)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-medium text-stone-700">Nội dung lời nhắn *</label>
                <span className="font-mono text-stone-400 tabular-nums">
                  {messageText.length}/500
                </span>
              </div>
              <textarea
                rows={4}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                maxLength={500}
                placeholder="Gửi lời hỏi thăm bà con, chúc sức khỏe các cụ hoặc chia sẻ tin vui gia đình..."
                className="w-full p-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 leading-relaxed focus:outline-none focus:border-emerald-900 resize-y"
              />
            </div>

            {canManage && (
              <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinNewMsg}
                  onChange={(e) => setPinNewMsg(e.target.checked)}
                  className="w-4 h-4 accent-emerald-900 rounded"
                />
                <span>Ghim làm thông báo đầu phòng</span>
              </label>
            )}

            {msgNotice && (
              <p
                role="status"
                className={`text-xs leading-relaxed px-3 py-2.5 rounded-xl border ${
                  msgNotice.tone === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {msgNotice.text}
              </p>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={sendingMsg || (!isSignedIn && !guestMessagingEnabled)}
                className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{sendingMsg ? 'Đang gửi...' : 'Gửi lời nhắn'}</span>
              </button>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] text-xs font-medium text-stone-700 hover:bg-[#FAF8F4] cursor-pointer transition-colors"
                >
                  Đăng nhập Google để đăng ngay không cần chờ duyệt
                </button>
              )}
            </div>
          </form>

          {/* Feed & Moderation */}
          <div className="lg:col-span-8 space-y-4">
            {canManage && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EFECE4]">
                <div className="flex items-center gap-1 p-1 bg-white border border-[#E7E2D8] rounded-xl">
                  {(
                    [
                      { id: 'approved', label: 'Đang hiển thị' },
                      { id: 'pending', label: `Chờ duyệt (${pendingCount})` },
                      { id: 'hidden', label: 'Đã ẩn' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPublicFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        publicFilter === tab.id
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-stone-500 tabular-nums">
                  {visibleMessages.length} lời nhắn
                </span>
              </div>
            )}

            {visibleMessages.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#E7E2D8] p-10 text-center space-y-2">
                <MessageSquare className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
                <p className="font-serif text-base font-semibold text-stone-800">
                  {publicFilter === 'pending'
                    ? 'Không có lời nhắn nào đang chờ duyệt'
                    : 'Chưa có lời nhắn nào trong mục này'}
                </p>
                <p className="text-xs text-stone-500">
                  Hãy là người đầu tiên gửi lời chào hỏi đến bà con dòng họ.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleMessages.map((msg) => {
                  const isOwn = Boolean(user && msg.senderUid === user.uid);
                  return (
                    <article
                      key={msg.id}
                      className={`rounded-2xl bg-white border p-4 sm:p-5 space-y-2.5 transition-colors ${
                        msg.isPinned ? 'border-emerald-900/35 bg-emerald-950/[0.015]' : 'border-[#E7E2D8]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {msg.senderMemberId ? (
                              <button
                                type="button"
                                onClick={() => onSelectProfile(msg.senderMemberId!)}
                                className="font-semibold text-sm text-emerald-950 hover:underline cursor-pointer"
                              >
                                {msg.senderName}
                              </button>
                            ) : (
                              <span className="font-semibold text-sm text-stone-900">
                                {msg.senderName}
                              </span>
                            )}
                            <span className="text-xs text-stone-400">·</span>
                            <span className="text-xs text-stone-500">
                              {msg.senderType === 'member' ? (
                                <span className="inline-flex items-center gap-1 text-emerald-900 font-medium">
                                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                  {msg.senderGeneration
                                    ? `Đời ${msg.senderGeneration}`
                                    : 'Thành viên'}
                                </span>
                              ) : (
                                'Khách thăm'
                              )}
                            </span>
                            {msg.isPinned && (
                              <>
                                <span className="text-xs text-stone-400">·</span>
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800">
                                  <Pin className="w-3 h-3" aria-hidden="true" />
                                  Ghim thông báo
                                </span>
                              </>
                            )}
                            {msg.status === 'pending' && (
                              <>
                                <span className="text-xs text-stone-400">·</span>
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                                  <Clock className="w-3 h-3" aria-hidden="true" />
                                  Chờ duyệt
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-[11px] text-stone-400 tabular-nums">
                            {formatTimeLabel(msg.createdAt)}
                          </p>
                        </div>

                        {(canManage || isOwn) && (
                          <div className="flex items-center gap-1">
                            {canManage && msg.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onModerateMessage(msg.id, { status: 'approved' })
                                }
                                title="Duyệt hiển thị công khai"
                                className="min-h-[34px] px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-medium inline-flex items-center gap-1 hover:bg-emerald-100 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Duyệt</span>
                              </button>
                            )}
                            {canManage && msg.status === 'approved' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onModerateMessage(msg.id, { isPinned: !msg.isPinned })
                                  }
                                  title={msg.isPinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                                  className="min-h-[34px] min-w-[34px] rounded-lg border border-[#E7E2D8] text-stone-600 hover:bg-[#FAF8F4] flex items-center justify-center cursor-pointer"
                                >
                                  <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onModerateMessage(msg.id, { status: 'hidden' })
                                  }
                                  title="Ẩn lời nhắn"
                                  className="min-h-[34px] min-w-[34px] rounded-lg border border-[#E7E2D8] text-stone-600 hover:bg-[#FAF8F4] flex items-center justify-center cursor-pointer"
                                >
                                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => void onDeleteMessage(msg.id)}
                              title="Xóa lời nhắn"
                              className="min-h-[34px] min-w-[34px] rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>

                      <p className="text-sm text-stone-800 whitespace-pre-line leading-relaxed">
                        {msg.content}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHANNEL 2: PRIVATE INBOX TO MANAGERS & ADMINS */}
      {channel === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Private Message Composer */}
          <form
            onSubmit={handleSubmitInbox}
            className="lg:col-span-5 rounded-2xl bg-white border border-[#E7E2D8] p-5 space-y-4 lg:sticky lg:top-20"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-900">
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium">Kênh riêng tư bảo mật</span>
              </div>
              <h2 className="font-serif text-lg font-semibold text-stone-900">
                Gửi tin nhắn riêng tới Quản lý &amp; Admin
              </h2>
              <p className="text-xs text-stone-500 leading-relaxed">
                Chỉ Quản lý và Quản trị viên dòng họ đọc được thư này. Dùng khi cần báo bổ sung thành viên mới, đính chính ngày giỗ hoặc xin xác thực tài khoản.
              </p>
            </div>

            {!isSignedIn && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-700">
                  Họ và tên người gửi *
                </label>
                <input
                  type="text"
                  value={inboxName}
                  onChange={(e) => setInboxName(e.target.value)}
                  maxLength={80}
                  placeholder="Ví dụ: Đinh Xuân Hòa"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-700">
                Số điện thoại / Zalo hoặc Email liên hệ lại
              </label>
              <input
                type="text"
                value={inboxContact}
                onChange={(e) => setInboxContact(e.target.value)}
                maxLength={160}
                placeholder={user?.email || 'Ví dụ: Zalo 09xx.xxx.xxx'}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-700">Chủ đề *</label>
              <input
                type="text"
                value={inboxSubject}
                onChange={(e) => setInboxSubject(e.target.value)}
                maxLength={120}
                placeholder="Ví dụ: Bổ sung thông tin cháu mới sinh / Đính chính ngày giỗ"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-medium text-stone-700">Nội dung chi tiết *</label>
                <span className="font-mono text-stone-400 tabular-nums">
                  {inboxBody.length}/1000
                </span>
              </div>
              <textarea
                rows={4}
                value={inboxBody}
                onChange={(e) => setInboxBody(e.target.value)}
                maxLength={1000}
                placeholder="Nhập thông tin cần báo với Quản lý / Admin..."
                className="w-full p-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 leading-relaxed focus:outline-none focus:border-emerald-900 resize-y"
              />
            </div>

            {inboxNotice && (
              <p
                role="status"
                className={`text-xs leading-relaxed px-3 py-2.5 rounded-xl border ${
                  inboxNotice.tone === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {inboxNotice.text}
              </p>
            )}

            <button
              type="submit"
              disabled={sendingInbox || (!isSignedIn && !guestMessagingEnabled)}
              className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{sendingInbox ? 'Đang gửi...' : 'Gửi tới Ban Quản trị'}</span>
            </button>
          </form>

          {/* Threads List (Admin sees all; Signed-in Member sees their own 2-way threads; Guest sees privacy explanation) */}
          <div className="lg:col-span-7 space-y-4">
            {!isSignedIn ? (
              <div className="rounded-2xl bg-white border border-[#E7E2D8] p-6 sm:p-8 space-y-4">
                <div className="flex items-center gap-2.5 text-emerald-950">
                  <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <h3 className="font-serif text-lg font-semibold">
                    Bảo mật hộp thư riêng tư
                  </h3>
                </div>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Vì quý khách đang ở chế độ Khách (chưa đăng nhập), thư gửi qua biểu mẫu bên trái sẽ đi thẳng vào hộp thư nội bộ của Quản lý và Admin — người khác không thể đọc được nội dung hay số điện thoại của quý khách.
                </p>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Nếu muốn <strong>nhắn tin trao đổi 2 chiều ngay trong ứng dụng</strong> và xem lịch sử phản hồi của Ban Quản trị, anh/chị hãy đăng nhập bằng tài khoản Google.
                </p>
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                >
                  Đăng nhập Google để xem hộp thư 2 chiều
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EFECE4]">
                  <h3 className="font-serif text-lg font-semibold text-stone-900">
                    {canManage ? 'Hộp thư đến Ban Quản trị' : 'Lịch sử trao đổi của bạn'}
                  </h3>
                  <div className="flex items-center gap-1 p-1 bg-white border border-[#E7E2D8] rounded-xl">
                    {(
                      [
                        { id: 'all', label: 'Tất cả' },
                        { id: 'new', label: 'Mới' },
                        { id: 'in_progress', label: 'Đang xử lý' },
                        { id: 'resolved', label: 'Đã xong' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setInboxFilter(st.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                          inboxFilter === st.id
                            ? 'bg-emerald-900 text-white'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredThreads.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#E7E2D8] p-10 text-center space-y-2">
                    <Inbox className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
                    <p className="font-serif text-base font-semibold text-stone-800">
                      Chưa có thư nào trong mục này
                    </p>
                    <p className="text-xs text-stone-500">
                      Mọi tin nhắn mới gửi tới Ban Quản trị sẽ xuất hiện ngay tại đây.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredThreads.map((thread) => {
                      const statusMeta = INBOX_STATUS_LABELS[thread.status];
                      const isExpanded = activeThreadId === thread.id;
                      return (
                        <article
                          key={thread.id}
                          className="rounded-2xl bg-white border border-[#E7E2D8] p-4 sm:p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                                <span className="font-semibold text-stone-900 text-sm">
                                  {thread.subject}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${statusMeta.tone}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </div>
                              <p className="text-xs text-stone-500">
                                Từ <strong className="text-stone-800">{thread.senderName}</strong>
                                {thread.senderType === 'guest' ? ' (Khách)' : ' (Thành viên)'}
                                {thread.contactInfo ? ` · Liên hệ: ${thread.contactInfo}` : ''} ·{' '}
                                {formatTimeLabel(thread.createdAt)}
                              </p>
                            </div>

                            {canManage && (
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={thread.status}
                                  onChange={(e) =>
                                    void onUpdateInboxStatus(
                                      thread.id,
                                      e.target.value as InboxThreadStatus
                                    )
                                  }
                                  aria-label="Trạng thái xử lý thư"
                                  className="min-h-[34px] px-2.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-800 cursor-pointer"
                                >
                                  <option value="new">Mới tiếp nhận</option>
                                  <option value="in_progress">Đang xử lý</option>
                                  <option value="resolved">Đã phản hồi</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteInboxThread(thread.id)}
                                  title="Xóa hộp thư này"
                                  className="min-h-[34px] min-w-[34px] rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>

                          <p className="text-sm text-stone-800 whitespace-pre-line leading-relaxed bg-[#FAF8F4] rounded-xl p-3.5 border border-[#EFECE4]">
                            {thread.message}
                          </p>

                          {/* Replies thread */}
                          {thread.replies.length > 0 && (
                            <div className="space-y-2 pl-3 border-l border-[#DCD6CA]">
                              {thread.replies.map((rep, idx) => (
                                <div key={`${thread.id}_rep_${idx}`} className="text-xs space-y-0.5">
                                  <div className="flex items-center gap-1.5 text-stone-500">
                                    <span className="font-semibold text-emerald-950">
                                      {rep.senderName}
                                    </span>
                                    <span>·</span>
                                    <span>
                                      {rep.senderRole === 'admin'
                                        ? 'Admin'
                                        : rep.senderRole === 'manager'
                                        ? 'Quản lý'
                                        : 'Người gửi'}
                                    </span>
                                    <span>·</span>
                                    <span className="tabular-nums">
                                      {formatTimeLabel(rep.createdAtIso)}
                                    </span>
                                  </div>
                                  <p className="text-sm text-stone-800 whitespace-pre-line">
                                    {rep.text}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Reply Box (Managers can always reply; Member can reply when thread not resolved) */}
                          {(canManage ||
                            (thread.senderType === 'member' && thread.status !== 'resolved')) && (
                            <div className="pt-1">
                              {!isExpanded ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveThreadId(thread.id);
                                    setReplyDraft('');
                                  }}
                                  className="text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
                                >
                                  Phản hồi cuộc trao đổi này ({thread.replies.length} phản hồi)
                                </button>
                              ) : (
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    type="text"
                                    value={replyDraft}
                                    onChange={(e) => setReplyDraft(e.target.value)}
                                    maxLength={500}
                                    placeholder="Nhập nội dung phản hồi..."
                                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                                  />
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={sendingReply || replyDraft.trim().length < 2}
                                      onClick={() => void handleSendReply(thread.id)}
                                      className="min-h-[40px] px-4 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                                    >
                                      {sendingReply ? 'Đang gửi...' : 'Gửi phản hồi'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setActiveThreadId(null)}
                                      className="min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] text-xs text-stone-600 hover:bg-[#FAF8F4] cursor-pointer"
                                    >
                                      Đóng
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
