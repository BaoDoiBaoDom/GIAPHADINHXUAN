import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  EyeOff,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  SquarePen,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ClanMessage,
  ClanMessageStatus,
  InboxThread,
  InboxThreadStatus,
  Member,
  UserRoleTier,
} from '../types/genealogy';
import {
  checkGuestCooldown,
  DEFAULT_COMMUNITY_SETTINGS,
  markGuestPostTimestamp,
  sanitizeMessageText,
  type CommunityInboxSettings,
} from '../utils/v54Tools';
import { ClanEmblem } from './ClanEmblem';
import { MemberAvatar } from './MemberAvatar';

interface CommunityHubViewProps {
  messages: ClanMessage[];
  inboxThreads: InboxThread[];
  members?: Member[];
  user: User | null;
  roleTier: UserRoleTier;
  verifiedMember?: Member;
  canManage: boolean;
  communitySettings: CommunityInboxSettings;
  onSaveCommunitySettings: (next: CommunityInboxSettings) => Promise<void>;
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
  }) => Promise<string | void>;
  onReplyInboxThread: (threadId: string, replyText: string) => Promise<void>;
  onUpdateInboxStatus: (threadId: string, status: InboxThreadStatus) => Promise<void>;
  onDeleteInboxThread: (threadId: string) => Promise<void>;
  onSelectProfile: (memberId: string) => void;
  onSignIn: () => Promise<void>;
}

type ActiveConversation =
  | { kind: 'group' }
  | { kind: 'bqt_guest' }
  | { kind: 'thread'; threadId: string };

type InboxListTab = 'all' | 'unread' | 'pending';

const QUICK_TOPICS = [
  'Bổ sung thành viên mới',
  'Đính chính ngày sinh / ngày giỗ',
  'Xác thực tài khoản thành viên',
  'Góp ý Đinh Xuân Tộc Phả',
];

const INBOX_STATUS_META: Record<InboxThreadStatus, { label: string; dot: string; text: string }> = {
  new: { label: 'Mới tiếp nhận', dot: 'bg-emerald-600', text: 'text-emerald-900' },
  in_progress: { label: 'Đang xử lý', dot: 'bg-sky-600', text: 'text-sky-800' },
  resolved: { label: 'Đã hoàn tất', dot: 'bg-stone-400', text: 'text-stone-500' },
};

function getShortFirstName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Khách';
  return parts[parts.length - 1];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ĐX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMessengerTime(iso?: string): string {
  if (!iso) return 'Vừa xong';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60 && d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return 'Hôm qua';
  }
  const diffDays = Math.floor(diffMs / 86_400_000);
  if (diffDays >= 0 && diffDays < 7) {
    const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return weekdays[d.getDay()];
  }
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

function formatBubbleTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function formatDayDivider(iso?: string): string {
  if (!iso) return 'Hôm nay';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Hôm nay';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Hôm nay';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Hôm qua';
  return d.toLocaleDateString('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getDayKey(iso?: string): string {
  if (!iso) return 'today';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'today';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export const CommunityHubView: React.FC<CommunityHubViewProps> = ({
  messages,
  inboxThreads,
  members = [],
  user,
  roleTier,
  verifiedMember,
  canManage,
  communitySettings,
  onSaveCommunitySettings,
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
  const isSignedIn = Boolean(user && user.emailVerified);
  const defaultMemberName =
    verifiedMember?.fullName || user?.displayName || user?.email?.split('@')[0] || '';

  // Navigation & Messenger/Zalo master-detail state
  const [activeConv, setActiveConv] = useState<ActiveConversation>({ kind: 'group' });
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [listTab, setListTab] = useState<InboxListTab>('all');
  const [groupModerationFilter, setGroupModerationFilter] = useState<
    'approved' | 'pending' | 'hidden'
  >('approved');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState<CommunityInboxSettings>(communitySettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [approvingAllPending, setApprovingAllPending] = useState(false);
  const [pinnedExpanded, setPinnedExpanded] = useState(false);

  useEffect(() => {
    setSettingsDraft(communitySettings);
  }, [communitySettings]);

  const roomDisplayName = communitySettings.groupRoomName || DEFAULT_COMMUNITY_SETTINGS.groupRoomName;
  const maxMsgLen = communitySettings.maxMessageLength || 500;
  const cooldownMs = Math.max(0, communitySettings.guestCooldownSeconds) * 1000;

  // Group chat composer state
  const [guestName, setGuestName] = useState('');
  const [groupDraft, setGroupDraft] = useState('');
  const [pinNewMsg, setPinNewMsg] = useState(false);
  const [sendingGroup, setSendingGroup] = useState(false);
  const [groupToast, setGroupToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Private thread reply composer
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // New Private Message Modal / Guest BQT Composer
  const [composeModalOpen, setComposeModalOpen] = useState(false);
  const [inboxName, setInboxName] = useState('');
  const [inboxContact, setInboxContact] = useState('');
  const [inboxSubject, setInboxSubject] = useState('');
  const [inboxBody, setInboxBody] = useState('');
  const [sendingInbox, setSendingInbox] = useState(false);
  const [inboxNotice, setInboxNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Fast lookup maps for member avatars
  const memberById = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const memberByLowerName = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      const key = m.fullName.trim().toLowerCase();
      if (key && !map.has(key)) map.set(key, m);
    }
    return map;
  }, [members]);

  const resolveMember = (memberId?: string, name?: string): Member | undefined => {
    if (memberId && memberById.has(memberId)) return memberById.get(memberId);
    if (name) return memberByLowerName.get(name.trim().toLowerCase());
    return undefined;
  };

  // Counts
  const pendingCount = useMemo(
    () => messages.filter((m) => m.status === 'pending').length,
    [messages]
  );

  const newInboxCount = useMemo(
    () => inboxThreads.filter((t) => t.status === 'new').length,
    [inboxThreads]
  );

  // Approved + own messages for group chat (chronological: oldest -> newest)
  const visibleGroupMessages = useMemo(() => {
    const filtered = messages.filter((m) => {
      if (!canManage) {
        return m.status === 'approved' || (user && m.senderUid === user.uid);
      }
      return m.status === groupModerationFilter;
    });
    return [...filtered].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  }, [messages, canManage, groupModerationFilter, user]);

  const pinnedGroupMessages = useMemo(
    () =>
      messages
        .filter((m) => m.status === 'approved' && m.isPinned)
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')),
    [messages]
  );

  const latestGroupMessage = useMemo(() => {
    const approved = messages
      .filter((m) => m.status === 'approved')
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    return approved[0] ?? messages[0];
  }, [messages]);

  // Sorted private threads
  const sortedThreads = useMemo(() => {
    return [...inboxThreads].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }, [inboxThreads]);

  // Filtered conversations by search query & list tab
  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedThreads.filter((t) => {
      if (listTab === 'unread' && t.status !== 'new') return false;
      if (listTab === 'pending') return false;
      if (!q) return true;
      const lastRep = t.replies[t.replies.length - 1]?.text ?? '';
      return (
        t.senderName.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q) ||
        lastRep.toLowerCase().includes(q)
      );
    });
  }, [sortedThreads, searchQuery, listTab]);

  const showGroupRowInList = useMemo(() => {
    if (listTab === 'unread' && !(canManage && pendingCount > 0)) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      'phòng giao lưu dòng họ cả họ'.includes(q) ||
      (latestGroupMessage?.content.toLowerCase().includes(q) ?? false) ||
      (latestGroupMessage?.senderName.toLowerCase().includes(q) ?? false)
    );
  }, [listTab, canManage, pendingCount, searchQuery, latestGroupMessage]);

  // Horizontal Messenger-style active people strip
  const quickPeopleStrip = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      key: string;
      name: string;
      shortName: string;
      member?: Member;
      threadId?: string;
      isOnline?: boolean;
    }> = [];

    // Prioritize people with inbox threads
    for (const t of sortedThreads) {
      const norm = t.senderName.trim().toLowerCase();
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      list.push({
        key: `thread_${t.id}`,
        name: t.senderName,
        shortName: getShortFirstName(t.senderName),
        member: resolveMember(undefined, t.senderName),
        threadId: t.id,
        isOnline: t.status === 'new',
      });
      if (list.length >= 7) break;
    }

    // Fill with recent group chat members
    if (list.length < 7) {
      const recentMsgs = [...messages]
        .filter((m) => m.status === 'approved')
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
      for (const m of recentMsgs) {
        const norm = m.senderName.trim().toLowerCase();
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        list.push({
          key: `msg_${m.id}`,
          name: m.senderName,
          shortName: getShortFirstName(m.senderName),
          member: resolveMember(m.senderMemberId, m.senderName),
          isOnline: m.senderType === 'member',
        });
        if (list.length >= 7) break;
      }
    }

    // Fill with living members who have photos if still sparse
    if (list.length < 6) {
      for (const m of members) {
        if (!m.isLiving || !m.photoUrl) continue;
        const norm = m.fullName.trim().toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        list.push({
          key: `mem_${m.id}`,
          name: m.fullName,
          shortName: getShortFirstName(m.fullName),
          member: m,
          isOnline: false,
        });
        if (list.length >= 7) break;
      }
    }

    return list;
  }, [sortedThreads, messages, members, memberById, memberByLowerName]);

  const activeThread = useMemo(() => {
    if (activeConv.kind !== 'thread') return null;
    return inboxThreads.find((t) => t.id === activeConv.threadId) ?? null;
  }, [activeConv, inboxThreads]);

  // Keep activeConv valid if a thread was deleted
  useEffect(() => {
    if (activeConv.kind === 'thread' && !activeThread) {
      setActiveConv({ kind: 'group' });
      setMobileShowChat(false);
    }
  }, [activeConv, activeThread]);

  // Smooth scroll to bottom when conversation changes or new messages arrive
  const scrollTriggerCount =
    activeConv.kind === 'group'
      ? visibleGroupMessages.length
      : activeConv.kind === 'thread'
      ? (activeThread?.replies.length ?? 0) + 1
      : 0;

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [activeConv, scrollTriggerCount, mobileShowChat]);

  const openConversation = (next: ActiveConversation) => {
    setActiveConv(next);
    setMobileShowChat(true);
    setGroupToast(null);
    setInboxNotice(null);
  };

  // Submit group chat message
  const handleSendGroupMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setGroupToast(null);

    if (!isSignedIn && !communitySettings.allowGuestChat) {
      setGroupToast({
        tone: 'err',
        text: 'Ban Quản trị đang tạm khóa gửi lời nhắn công khai cho Khách. Vui lòng đăng nhập Google hoặc nhắn riêng BQT.',
      });
      return;
    }

    const senderName = isSignedIn ? defaultMemberName : sanitizeMessageText(guestName, 80);
    const content = sanitizeMessageText(groupDraft, maxMsgLen);

    if (senderName.length < 2) {
      setGroupToast({
        tone: 'err',
        text: 'Vui lòng nhập họ tên hoặc danh xưng trước khi gửi tin nhắn.',
      });
      return;
    }
    if (content.length < 2) return;

    if (!isSignedIn && cooldownMs > 0) {
      const cd = checkGuestCooldown('chat', cooldownMs);
      if (!cd.allowed) {
        setGroupToast({
          tone: 'err',
          text: `Vui lòng đợi ${cd.waitSeconds} giây trước khi gửi tin nhắn tiếp theo.`,
        });
        return;
      }
    }

    setSendingGroup(true);
    try {
      await onPostMessage({
        senderName,
        content,
        isPinned: canManage && pinNewMsg,
      });
      if (!isSignedIn) markGuestPostTimestamp('chat');
      setGroupDraft('');
      setPinNewMsg(false);
      if (!isSignedIn) {
        setGroupToast({
          tone: 'ok',
          text: communitySettings.guestAutoApprove
            ? 'Đã đăng lời nhắn lên phòng chung ngay lập tức.'
            : 'Đã gửi lời nhắn. Lời nhắn của Khách sẽ hiển thị công khai sau khi Ban Quản trị duyệt.',
        });
      }
    } catch (err) {
      setGroupToast({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Không thể gửi tin nhắn lúc này.',
      });
    } finally {
      setSendingGroup(false);
    }
  };

  // Submit new private inbox thread (from Modal or Guest BQT chat pane)
  const handleCreatePrivateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    setInboxNotice(null);

    if (!isSignedIn && !communitySettings.allowGuestPrivateInbox) {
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
      setInboxNotice({
        tone: 'err',
        text: 'Vui lòng chọn hoặc nhập chủ đề ngắn gọn (vd: Bổ sung thành viên).',
      });
      return;
    }
    if (message.length < 4) {
      setInboxNotice({ tone: 'err', text: 'Vui lòng nhập nội dung cần trao đổi.' });
      return;
    }

    if (!isSignedIn && cooldownMs > 0) {
      const cd = checkGuestCooldown('inbox', cooldownMs);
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
      const createdId = await onCreateInboxThread({
        senderName,
        contactInfo: contactInfo || undefined,
        subject,
        message,
      });
      if (!isSignedIn) markGuestPostTimestamp('inbox');
      setInboxSubject('');
      setInboxBody('');

      if (isSignedIn && typeof createdId === 'string' && createdId) {
        setComposeModalOpen(false);
        openConversation({ kind: 'thread', threadId: createdId });
      } else {
        setInboxNotice({
          tone: 'ok',
          text: 'Đã gửi tin nhắn riêng an toàn tới Ban Quản trị (chỉ Quản lý & Admin mới xem được). Cảm ơn quý khách!',
        });
      }
    } catch (err) {
      setInboxNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Không thể gửi tin nhắn lúc này.',
      });
    } finally {
      setSendingInbox(false);
    }
  };

  // Send reply inside an active private thread
  const handleSendThreadReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeThread) return;
    const clean = sanitizeMessageText(replyDraft, 500);
    if (clean.length < 2) return;
    setSendingReply(true);
    try {
      await onReplyInboxThread(activeThread.id, clean);
      setReplyDraft('');
    } finally {
      setSendingReply(false);
    }
  };

  const renderPersonAvatar = (
    name: string,
    member?: Member,
    sizeClass = 'w-12 h-12 text-sm',
    badge?: 'online' | 'lock'
  ) => {
    return (
      <div className={`relative shrink-0 ${sizeClass}`}>
        {member ? (
          <div className="w-full h-full rounded-full overflow-hidden">
            <MemberAvatar member={member} size="fill" />
          </div>
        ) : (
          <div className="w-full h-full rounded-full bg-emerald-950/[0.08] border border-emerald-900/15 text-emerald-950 font-serif font-semibold flex items-center justify-center select-none">
            {getInitials(name)}
          </div>
        )}
        {badge === 'online' && (
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-600 ring-2 ring-white"
          />
        )}
        {badge === 'lock' && (
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white border border-[#E7E2D8] flex items-center justify-center text-emerald-900"
          >
            <Lock className="w-2.5 h-2.5" />
          </span>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="Hộp thư và phòng trò chuyện dòng họ"
      className="h-[calc(100dvh-146px)] md:h-[calc(100dvh-104px)] min-h-[540px] max-h-[860px] rounded-2xl bg-white border border-[#E7E2D8] shadow-xs overflow-hidden flex"
    >
      {/* =====================================================================
       * LEFT PANE: MESSENGER / ZALO CONVERSATION LIST
       * Visible always on md+, and on mobile when mobileShowChat === false
       * ===================================================================== */}
      <aside
        className={`w-full md:w-[340px] lg:w-[376px] md:border-r border-[#E7E2D8] bg-white flex flex-col shrink-0 ${
          mobileShowChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Top Messenger-style Header */}
        <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="font-serif text-2xl font-bold text-emerald-950 tracking-tight truncate">
              Hộp thư
            </h1>
            {canManage && newInboxCount + pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-900 text-white font-mono text-[11px] font-semibold tabular-nums">
                {newInboxCount + pendingCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 relative">
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setSettingsDraft(communitySettings);
                  setSettingsModalOpen(true);
                }}
                aria-label="Tùy chỉnh hộp thư"
                title="Tùy chỉnh hộp thư, kiểm duyệt & hiển thị"
                className="w-9 h-9 rounded-full bg-[#F3F1EC] text-stone-700 hover:bg-[#E7E2D8] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Settings2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setInboxNotice(null);
                setComposeModalOpen(true);
              }}
              aria-label="Soạn tin nhắn riêng tới Ban Quản trị"
              title="Soạn tin nhắn riêng tới Ban Quản trị"
              className="w-9 h-9 rounded-full bg-[#F3F1EC] text-emerald-950 hover:bg-[#E7E2D8] flex items-center justify-center transition-colors cursor-pointer"
            >
              <SquarePen className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Rounded Messenger-style Search Input */}
        <div className="px-4 pb-3 shrink-0">
          <div className="relative">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm cuộc trò chuyện, người gửi..."
              className="w-full h-9 pl-9 pr-8 rounded-full bg-[#F3F1EC] text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Horizontal Quick-Contact / Stories-style Strip (Messenger Inspired) */}
        {communitySettings.showQuickPeopleStrip && (
        <div className="px-3 pb-3 border-b border-[#F2EFE9] shrink-0">
          <div className="flex items-start gap-3 overflow-x-auto pb-1 no-scrollbar">
            {/* Quick Compose Circle */}
            <button
              type="button"
              onClick={() => {
                setInboxNotice(null);
                setComposeModalOpen(true);
              }}
              className="flex flex-col items-center gap-1 w-[58px] shrink-0 group cursor-pointer"
            >
              <div className="relative w-12 h-12">
                {verifiedMember ? (
                  <div className="w-12 h-12 rounded-full overflow-hidden ring-1 ring-[#E7E2D8]">
                    <MemberAvatar member={verifiedMember} size="fill" />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#F3F1EC] border border-[#E7E2D8] flex items-center justify-center text-emerald-950 font-serif font-semibold text-sm">
                    {defaultMemberName ? getInitials(defaultMemberName) : 'BQT'}
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-900 text-white ring-2 ring-white flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Plus className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />
                </span>
              </div>
              <span className="text-[11px] text-stone-600 truncate w-full text-center font-medium">
                Nhắn BQT
              </span>
            </button>

            {/* Clan Group Quick Circle */}
            <button
              type="button"
              onClick={() => openConversation({ kind: 'group' })}
              className="flex flex-col items-center gap-1 w-[58px] shrink-0 group cursor-pointer"
            >
              <div className="relative w-12 h-12">
                <ClanEmblem size="md" />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>
              <span className="text-[11px] text-stone-700 truncate w-full text-center font-medium">
                Cả họ
              </span>
            </button>

            {/* Recent Active Contacts */}
            {quickPeopleStrip.map((person) => (
              <button
                key={person.key}
                type="button"
                onClick={() => {
                  if (person.threadId && isSignedIn) {
                    openConversation({ kind: 'thread', threadId: person.threadId });
                  } else if (person.member) {
                    onSelectProfile(person.member.id);
                  } else {
                    openConversation({ kind: 'group' });
                  }
                }}
                title={person.name}
                className="flex flex-col items-center gap-1 w-[58px] shrink-0 group cursor-pointer"
              >
                {renderPersonAvatar(
                  person.name,
                  person.member,
                  'w-12 h-12 text-sm',
                  person.isOnline ? 'online' : undefined
                )}
                <span className="text-[11px] text-stone-600 truncate w-full text-center">
                  {person.shortName}
                </span>
              </button>
            ))}
          </div>
        </div>
        )}

        {/* Zalo-style Subtle Filter Strip */}
        <div className="px-4 py-2 flex items-center gap-1.5 border-b border-[#F2EFE9] shrink-0">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              ...(isSignedIn
                ? [
                    {
                      id: 'unread',
                      label: newInboxCount > 0 ? `Chưa xử lý (${newInboxCount})` : 'Chưa xử lý',
                    },
                  ]
                : []),
              ...(canManage && pendingCount > 0
                ? [{ id: 'pending', label: `Chờ duyệt (${pendingCount})` }]
                : []),
            ] as Array<{ id: InboxListTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setListTab(tab.id);
                if (tab.id === 'pending') {
                  setGroupModerationFilter('pending');
                  openConversation({ kind: 'group' });
                }
              }}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                listTab === tab.id
                  ? 'bg-emerald-950/[0.09] text-emerald-950 font-semibold'
                  : 'text-stone-500 hover:bg-[#F3F1EC] hover:text-stone-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Conversation Rows List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#F6F3ED]">
          {/* Row 1: Clan Group Chat (Pinned Top) */}
          {showGroupRowInList && (
            <button
              type="button"
              onClick={() => {
                if (listTab === 'pending') setGroupModerationFilter('pending');
                else setGroupModerationFilter('approved');
                openConversation({ kind: 'group' });
              }}
              className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                activeConv.kind === 'group'
                  ? 'bg-emerald-950/[0.06]'
                  : 'hover:bg-[#FAF8F4]'
              }`}
            >
              <div className="relative shrink-0">
                <ClanEmblem size="md" />
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[14px] text-stone-900 truncate flex items-center gap-1.5">
                    <span className="truncate">{roomDisplayName}</span>
                    <Pin className="w-3 h-3 text-emerald-800 shrink-0" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
                    {formatMessengerTime(latestGroupMessage?.createdAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <p className="text-[13px] text-stone-500 truncate">
                    {latestGroupMessage ? (
                      <>
                        <span className="text-stone-700 font-medium">
                          {getShortFirstName(latestGroupMessage.senderName)}:
                        </span>{' '}
                        {latestGroupMessage.content}
                      </>
                    ) : (
                      'Không gian trò chuyện & lưu bút chung cả họ'
                    )}
                  </p>
                  {canManage && pendingCount > 0 && (
                    <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-amber-600 text-white font-mono text-[10px] font-semibold">
                      {pendingCount}
                    </span>
                  )}
                </div>
              </div>
            </button>
          )}

          {/* Dedicated "Nhắn riêng Ban Quản trị" row for Guests or Members with no threads yet */}
          {(!isSignedIn || sortedThreads.length === 0) && listTab === 'all' && (
            <button
              type="button"
              onClick={() => openConversation({ kind: 'bqt_guest' })}
              className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                activeConv.kind === 'bqt_guest'
                  ? 'bg-emerald-950/[0.06]'
                  : 'hover:bg-[#FAF8F4]'
              }`}
            >
              <div className="relative w-12 h-12 rounded-full bg-emerald-900 text-amber-100 flex items-center justify-center shrink-0 shadow-xs">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white border border-[#E7E2D8] flex items-center justify-center text-emerald-900">
                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[14px] text-stone-900 truncate">
                    Ban Quản trị Tộc Phả
                  </span>
                  <span className="text-[11px] text-emerald-800 font-medium shrink-0">
                    Riêng tư
                  </span>
                </div>
                <p className="text-[13px] text-stone-500 truncate mt-0.5">
                  Nhắn riêng bổ sung hồ sơ, đính chính, xác thực...
                </p>
              </div>
            </button>
          )}

          {/* Private Inbox Thread Rows (Messenger / Zalo Style) */}
          {isSignedIn &&
            filteredThreads.map((thread) => {
              const isSelected =
                activeConv.kind === 'thread' && activeConv.threadId === thread.id;
              const isUnread = thread.status === 'new';
              const lastReply = thread.replies[thread.replies.length - 1];
              const previewSender = lastReply
                ? lastReply.senderName === defaultMemberName
                  ? 'Bạn'
                  : getShortFirstName(lastReply.senderName)
                : thread.senderUid === user?.uid
                ? 'Bạn'
                : getShortFirstName(thread.senderName);
              const previewText = lastReply ? lastReply.text : thread.message;
              const matchedMember = resolveMember(undefined, thread.senderName);
              const rowTitle = canManage ? thread.senderName : thread.subject;
              const rowSubtitle = canManage ? thread.subject : 'Ban Quản trị Tộc Phả';

              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => openConversation({ kind: 'thread', threadId: thread.id })}
                  className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer relative ${
                    isSelected ? 'bg-emerald-950/[0.06]' : 'hover:bg-[#FAF8F4]'
                  }`}
                >
                  {/* Unread Indicator Dot on Left (Messenger style) */}
                  {isUnread && (
                    <span
                      aria-label="Chưa xử lý"
                      className="w-2 h-2 rounded-full bg-emerald-700 shrink-0 -ml-1.5"
                    />
                  )}

                  {canManage ? (
                    renderPersonAvatar(thread.senderName, matchedMember, 'w-12 h-12 text-sm', 'lock')
                  ) : (
                    <div className="relative w-12 h-12 rounded-full bg-emerald-900/10 border border-emerald-900/20 text-emerald-950 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[14px] truncate ${
                          isUnread ? 'font-bold text-stone-950' : 'font-semibold text-stone-800'
                        }`}
                      >
                        {rowTitle}
                      </span>
                      <span
                        className={`text-[11px] tabular-nums shrink-0 ${
                          isUnread ? 'font-semibold text-emerald-800' : 'text-stone-400'
                        }`}
                      >
                        {formatMessengerTime(thread.updatedAt || thread.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-900/80 truncate">{rowSubtitle}</p>
                    <p
                      className={`text-[13px] truncate mt-0.5 ${
                        isUnread ? 'font-semibold text-stone-900' : 'text-stone-500'
                      }`}
                    >
                      {previewSender}: {previewText}
                    </p>
                  </div>
                </button>
              );
            })}

          {/* Empty search state */}
          {!showGroupRowInList && filteredThreads.length === 0 && (
            <div className="px-6 py-12 text-center space-y-2">
              <MessageSquare className="w-7 h-7 text-stone-300 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-stone-700">Không tìm thấy cuộc trò chuyện</p>
              <p className="text-xs text-stone-400">
                Thử từ khóa khác hoặc bấm nút soạn tin ở góc trên.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* =====================================================================
       * RIGHT PANE: ACTIVE CHAT WINDOW (GROUP CHAT / PRIVATE 2-WAY / GUEST BQT)
       * ===================================================================== */}
      <main
        className={`flex-1 min-w-0 flex flex-col bg-[#FAF8F4] ${
          mobileShowChat ? 'flex' : 'hidden md:flex'
        }`}
      >
        {/* -------------------------------------------------------------------
         * MODE A: PHÒNG GIAO LƯU DÒNG HỌ (GROUP CHAT)
         * ------------------------------------------------------------------- */}
        {activeConv.kind === 'group' && (
          <>
            {/* Chat Header */}
            <header className="h-[60px] px-3 sm:px-4 bg-white border-b border-[#E7E2D8] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowChat(false)}
                  aria-label="Quay lại danh sách hộp thư"
                  className="md:hidden w-9 h-9 -ml-1 rounded-full hover:bg-[#F3F1EC] flex items-center justify-center text-stone-700 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <ClanEmblem size="sm" />
                <div className="min-w-0">
                  <h2 className="font-sans font-semibold text-sm sm:text-[15px] text-stone-950 truncate leading-tight">
                    {roomDisplayName}
                  </h2>
                  <p className="text-[11px] text-stone-500 truncate">
                    {messages.filter((m) => m.status === 'approved').length} lời nhắn
                    {communitySettings.guestAutoApprove
                      ? ' · Đăng trực tiếp không cần duyệt'
                      : ' · Không gian chung con cháu'}
                  </p>
                </div>
              </div>

              {/* Compact Manager Moderation Filter inside Group Chat Header */}
              {canManage && (
                <div className="flex items-center gap-1 p-0.5 rounded-full bg-[#F3F1EC] shrink-0">
                  {(
                    [
                      { id: 'approved', label: 'Công khai' },
                      {
                        id: 'pending',
                        label: pendingCount > 0 ? `Chờ (${pendingCount})` : 'Chờ duyệt',
                      },
                      { id: 'hidden', label: 'Đã ẩn' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setGroupModerationFilter(f.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                        groupModerationFilter === f.id
                          ? 'bg-white text-emerald-950 shadow-2xs font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </header>

            {/* Optional Custom Welcome / Etiquette Notice */}
            {communitySettings.welcomeNotice && (
              <div className="bg-emerald-950/[0.04] border-b border-[#EFECE4] px-3.5 py-1.5 text-xs text-emerald-950 shrink-0">
                {communitySettings.welcomeNotice}
              </div>
            )}

            {/* Zalo-style Pinned Announcement Bar */}
            {communitySettings.showPinnedBanner &&
              pinnedGroupMessages.length > 0 &&
              groupModerationFilter === 'approved' && (
              <div className="bg-white/95 border-b border-[#EFECE4] px-3.5 py-2 shrink-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Pin className="w-3.5 h-3.5 text-emerald-800 mt-0.5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 text-xs">
                      <span className="font-semibold text-emerald-950">
                        Thông báo ghim ({pinnedGroupMessages.length}):{' '}
                      </span>
                      <span className="text-stone-700">
                        {pinnedExpanded
                          ? pinnedGroupMessages[0].content
                          : pinnedGroupMessages[0].content.slice(0, 110) +
                            (pinnedGroupMessages[0].content.length > 110 ? '…' : '')}
                      </span>
                    </div>
                  </div>
                  {(pinnedGroupMessages.length > 1 || pinnedGroupMessages[0].content.length > 110) && (
                    <button
                      type="button"
                      onClick={() => setPinnedExpanded((v) => !v)}
                      className="text-[11px] font-medium text-emerald-900 hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                    >
                      <span>{pinnedExpanded ? 'Thu gọn' : 'Xem thêm'}</span>
                      {pinnedExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {pinnedExpanded && pinnedGroupMessages.length > 1 && (
                  <div className="mt-2 pt-2 border-t border-[#F2EFE9] space-y-1.5 pl-5">
                    {pinnedGroupMessages.slice(1).map((pm) => (
                      <p key={pm.id} className="text-xs text-stone-700">
                        <strong className="text-stone-900">{pm.senderName}:</strong> {pm.content}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Chat Messages Stream (Chronological Bubbles) */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3"
            >
              {visibleGroupMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2">
                  <ClanEmblem size="md" />
                  <p className="font-serif text-base font-semibold text-stone-800">
                    {groupModerationFilter === 'pending'
                      ? 'Không có lời nhắn nào chờ duyệt'
                      : 'Bắt đầu cuộc trò chuyện cùng dòng họ'}
                  </p>
                  <p className="text-xs text-stone-500 max-w-xs">
                    Gửi lời hỏi thăm sức khỏe các cụ, chia sẻ tin vui gia đình hoặc lời chúc đến bà con.
                  </p>
                </div>
              ) : (
                visibleGroupMessages.map((msg, idx) => {
                  const prev = visibleGroupMessages[idx - 1];
                  const showDayDivider =
                    idx === 0 || getDayKey(prev?.createdAt) !== getDayKey(msg.createdAt);
                  const isOwn = Boolean(user && msg.senderUid && msg.senderUid === user.uid);
                  const matchedMember = resolveMember(msg.senderMemberId, msg.senderName);
                  const isSameSenderAsPrev =
                    !showDayDivider &&
                    prev &&
                    prev.senderName === msg.senderName &&
                    prev.senderUid === msg.senderUid;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDayDivider && (
                        <div className="flex justify-center py-1.5">
                          <span className="px-3 py-0.5 rounded-full bg-stone-200/75 text-[11px] font-medium text-stone-600">
                            {formatDayDivider(msg.createdAt)}
                          </span>
                        </div>
                      )}

                      <div
                        className={`flex items-end gap-2 group ${
                          isOwn ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {/* Left Avatar for Incoming */}
                        {!isOwn && (
                          <div className="w-8 shrink-0">
                            {!isSameSenderAsPrev ? (
                              <button
                                type="button"
                                onClick={() =>
                                  matchedMember ? onSelectProfile(matchedMember.id) : undefined
                                }
                                className={matchedMember ? 'cursor-pointer' : 'cursor-default'}
                                title={msg.senderName}
                              >
                                {renderPersonAvatar(msg.senderName, matchedMember, 'w-8 h-8 text-[11px]')}
                              </button>
                            ) : (
                              <span className="block w-8" />
                            )}
                          </div>
                        )}

                        <div
                          className={`max-w-[82%] sm:max-w-[72%] space-y-1 ${
                            isOwn ? 'items-end flex flex-col' : 'items-start flex flex-col'
                          }`}
                        >
                          {/* Sender Name Header (Incoming only, when sender changes) */}
                          {!isOwn && !isSameSenderAsPrev && (
                            <div className="flex flex-wrap items-center gap-1.5 px-1 text-[11px]">
                              {matchedMember ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectProfile(matchedMember.id)}
                                  className="font-semibold text-stone-700 hover:text-emerald-900 hover:underline cursor-pointer"
                                >
                                  {msg.senderName}
                                </button>
                              ) : (
                                <span className="font-semibold text-stone-700">
                                  {msg.senderName}
                                </span>
                              )}
                              {msg.senderType === 'member' ? (
                                <span className="inline-flex items-center gap-0.5 text-emerald-800">
                                  <UserCheck className="w-3 h-3" aria-hidden="true" />
                                  {msg.senderGeneration ? `Đời ${msg.senderGeneration}` : 'Thành viên'}
                                </span>
                              ) : (
                                <span className="text-stone-400">Khách</span>
                              )}
                            </div>
                          )}

                          {/* Chat Bubble */}
                          <div
                            className={`${
                              communitySettings.compactBubbles
                                ? 'px-3 py-1.5 text-[13px] leading-snug'
                                : 'px-3.5 py-2.5 text-[14px] leading-relaxed'
                            } whitespace-pre-line break-words ${
                              isOwn
                                ? 'bg-[#065039] text-white rounded-2xl rounded-br-sm shadow-2xs'
                                : 'bg-white text-stone-800 border border-[#E7E2D8] rounded-2xl rounded-bl-sm shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                            } ${msg.isPinned ? 'ring-1 ring-amber-400/70' : ''}`}
                          >
                            {msg.isPinned && (
                              <div
                                className={`flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider mb-1 ${
                                  isOwn ? 'text-amber-200' : 'text-amber-800'
                                }`}
                              >
                                <Pin className="w-3 h-3" aria-hidden="true" />
                                <span>Thông báo ghim</span>
                              </div>
                            )}
                            {msg.content}
                          </div>

                          {/* Timestamp + Moderation Action Row */}
                          <div
                            className={`flex flex-wrap items-center gap-2 px-1 text-[10px] text-stone-400 ${
                              isOwn ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            <span className="tabular-nums">{formatBubbleTime(msg.createdAt)}</span>
                            {msg.status === 'pending' && (
                              <span className="inline-flex items-center gap-0.5 text-amber-700 font-medium">
                                <Clock className="w-3 h-3" aria-hidden="true" />
                                Chờ duyệt
                              </span>
                            )}
                            {isOwn && msg.status === 'approved' && (
                              <CheckCheck className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                            )}

                            {(canManage || isOwn) && (
                              <span className="inline-flex items-center gap-1.5 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                {canManage && msg.status !== 'approved' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onModerateMessage(msg.id, { status: 'approved' })
                                    }
                                    className="text-emerald-800 font-semibold hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    Duyệt
                                  </button>
                                )}
                                {canManage && msg.status === 'approved' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void onModerateMessage(msg.id, {
                                          isPinned: !msg.isPinned,
                                        })
                                      }
                                      className="text-stone-600 hover:text-emerald-900 cursor-pointer"
                                      title={msg.isPinned ? 'Bỏ ghim' : 'Ghim thông báo'}
                                    >
                                      {msg.isPinned ? 'Bỏ ghim' : 'Ghim'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void onModerateMessage(msg.id, { status: 'hidden' })
                                      }
                                      className="text-stone-500 hover:text-stone-800 cursor-pointer"
                                      title="Ẩn lời nhắn"
                                    >
                                      <EyeOff className="w-3 h-3 inline" />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void onDeleteMessage(msg.id)}
                                  className="text-rose-600 hover:text-rose-800 cursor-pointer"
                                  title="Xóa lời nhắn"
                                >
                                  <Trash2 className="w-3 h-3 inline" />
                                </button>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Group Chat Feedback Toast */}
            {groupToast && (
              <div className="px-4 py-2 bg-white border-t border-[#EFECE4] shrink-0">
                <p
                  role="status"
                  className={`text-xs px-3 py-1.5 rounded-xl border ${
                    groupToast.tone === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {groupToast.text}
                </p>
              </div>
            )}

            {/* Messenger / Zalo Bottom Composer */}
            <form
              onSubmit={handleSendGroupMessage}
              className="px-3 sm:px-4 py-2.5 bg-white border-t border-[#E7E2D8] space-y-2 shrink-0"
            >
              {!isSignedIn && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    maxLength={80}
                    placeholder="Tên / danh xưng của quý khách (vd: Đinh Xuân Nam)..."
                    className="flex-1 h-8 px-3 rounded-full bg-[#FAF8F4] border border-[#E7E2D8] text-xs text-stone-900 focus:outline-none focus:border-emerald-900"
                  />
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="h-8 px-3 rounded-full border border-emerald-900/25 bg-emerald-50 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                  >
                    Đăng nhập
                  </button>
                </div>
              )}

              <div className="flex items-end gap-2">
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setPinNewMsg((v) => !v)}
                    title={pinNewMsg ? 'Đang bật: Ghim tin nhắn này' : 'Ghim làm thông báo'}
                    aria-label="Ghim làm thông báo"
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      pinNewMsg
                        ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400'
                        : 'bg-[#F3F1EC] text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <Pin className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <div className="flex-1 bg-[#F3F1EC] rounded-3xl px-4 py-2 flex items-center gap-2 focus-within:ring-2 focus-within:ring-emerald-900/20">
                  <textarea
                    rows={1}
                    value={groupDraft}
                    onChange={(e) => setGroupDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendGroupMessage();
                      }
                    }}
                    maxLength={maxMsgLen}
                    placeholder={
                      !isSignedIn && !communitySettings.allowGuestChat
                        ? 'Ban Quản trị đang tạm khóa chat Khách...'
                        : `Nhắn tin tới ${roomDisplayName}...`
                    }
                    disabled={sendingGroup || (!isSignedIn && !communitySettings.allowGuestChat)}
                    className="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none resize-none max-h-24 leading-snug"
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    sendingGroup ||
                    groupDraft.trim().length < 2 ||
                    (!isSignedIn && !communitySettings.allowGuestChat)
                  }
                  aria-label="Gửi tin nhắn"
                  className="w-10 h-10 rounded-full bg-[#065039] text-white hover:bg-emerald-800 disabled:opacity-40 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          </>
        )}

        {/* -------------------------------------------------------------------
         * MODE B: PRIVATE 2-WAY THREAD (ZALO / MESSENGER BUBBLE THREAD)
         * ------------------------------------------------------------------- */}
        {activeConv.kind === 'thread' && activeThread && (
          <>
            {/* Thread Header */}
            <header className="h-[60px] px-3 sm:px-4 bg-white border-b border-[#E7E2D8] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowChat(false)}
                  aria-label="Quay lại danh sách hộp thư"
                  className="md:hidden w-9 h-9 -ml-1 rounded-full hover:bg-[#F3F1EC] flex items-center justify-center text-stone-700 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                {canManage ? (
                  renderPersonAvatar(
                    activeThread.senderName,
                    resolveMember(undefined, activeThread.senderName),
                    'w-9 h-9 text-xs'
                  )
                ) : (
                  <div className="w-9 h-9 rounded-full bg-emerald-900 text-amber-100 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="font-sans font-semibold text-sm sm:text-[15px] text-stone-950 truncate leading-tight">
                    {canManage ? activeThread.senderName : activeThread.subject}
                  </h2>
                  <p className="text-[11px] text-stone-500 truncate flex items-center gap-1">
                    <Lock className="w-3 h-3 text-emerald-800 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {canManage
                        ? activeThread.contactInfo || activeThread.subject
                        : 'Riêng tư với Ban Quản trị'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {canManage ? (
                  <>
                    <select
                      value={activeThread.status}
                      onChange={(e) =>
                        void onUpdateInboxStatus(
                          activeThread.id,
                          e.target.value as InboxThreadStatus
                        )
                      }
                      aria-label="Trạng thái xử lý hộp thư"
                      className="h-8 px-2.5 rounded-full border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-medium text-stone-800 cursor-pointer"
                    >
                      <option value="new">Mới tiếp nhận</option>
                      <option value="in_progress">Đang xử lý</option>
                      <option value="resolved">Đã hoàn tất</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void onDeleteInboxThread(activeThread.id)}
                      title="Xóa cuộc trò chuyện này"
                      aria-label="Xóa cuộc trò chuyện"
                      className="w-8 h-8 rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF8F4] border border-[#E7E2D8] text-[11px] font-medium ${
                      INBOX_STATUS_META[activeThread.status].text
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        INBOX_STATUS_META[activeThread.status].dot
                      }`}
                    />
                    {INBOX_STATUS_META[activeThread.status].label}
                  </span>
                )}
              </div>
            </header>

            {/* Thread Bubbles Area */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3"
            >
              {/* Archival Thread Context Banner */}
              <div className="max-w-md mx-auto rounded-2xl bg-white border border-[#E7E2D8] p-3.5 text-center space-y-1 shadow-2xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
                  {activeThread.subject}
                </p>
                <p className="text-xs text-stone-500">
                  Từ <strong className="text-stone-700">{activeThread.senderName}</strong>
                  {activeThread.senderType === 'guest' ? ' (Khách)' : ' (Thành viên)'}
                  {activeThread.contactInfo ? ` · ${activeThread.contactInfo}` : ''}
                </p>
                <p className="text-[11px] text-stone-400">
                  Chỉ người gửi và Ban Quản trị Tộc Phả mới xem được cuộc trò chuyện này.
                </p>
              </div>

              {/* Opening Message Bubble */}
              {(() => {
                const isMine = Boolean(user && activeThread.senderUid === user.uid);
                return (
                  <div className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                    {!isMine &&
                      renderPersonAvatar(
                        activeThread.senderName,
                        resolveMember(undefined, activeThread.senderName),
                        'w-8 h-8 text-[11px]'
                      )}
                    <div
                      className={`max-w-[82%] sm:max-w-[72%] space-y-1 flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      {!isMine && (
                        <span className="px-1 text-[11px] font-semibold text-stone-700">
                          {activeThread.senderName}
                        </span>
                      )}
                      <div
                        className={`px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-line break-words ${
                          isMine
                            ? 'bg-[#065039] text-white rounded-2xl rounded-br-sm'
                            : 'bg-white text-stone-800 border border-[#E7E2D8] rounded-2xl rounded-bl-sm'
                        }`}
                      >
                        {activeThread.message}
                      </div>
                      <span className="px-1 text-[10px] text-stone-400 tabular-nums">
                        {formatDayDivider(activeThread.createdAt)} ·{' '}
                        {formatBubbleTime(activeThread.createdAt)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Subsequent Replies as Real Chat Bubbles */}
              {activeThread.replies.map((rep, idx) => {
                const repIsStaff = rep.senderRole === 'admin' || rep.senderRole === 'manager';
                const isMine = canManage ? repIsStaff : !repIsStaff;
                return (
                  <div
                    key={`${activeThread.id}_rep_${idx}`}
                    className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isMine && (
                      <div className="w-8 h-8 rounded-full bg-emerald-900 text-amber-100 flex items-center justify-center shrink-0">
                        {repIsStaff ? (
                          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <span className="font-serif text-[11px] font-semibold">
                            {getInitials(rep.senderName)}
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      className={`max-w-[82%] sm:max-w-[72%] space-y-1 flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      {!isMine && (
                        <span className="px-1 text-[11px] font-semibold text-emerald-900">
                          {rep.senderName}
                          {rep.senderRole === 'admin'
                            ? ' · Admin'
                            : rep.senderRole === 'manager'
                            ? ' · Quản lý'
                            : ''}
                        </span>
                      )}
                      <div
                        className={`px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-line break-words ${
                          isMine
                            ? 'bg-[#065039] text-white rounded-2xl rounded-br-sm'
                            : 'bg-white text-stone-800 border border-[#E7E2D8] rounded-2xl rounded-bl-sm'
                        }`}
                      >
                        {rep.text}
                      </div>
                      <span className="px-1 text-[10px] text-stone-400 tabular-nums inline-flex items-center gap-1">
                        <span>{formatBubbleTime(rep.createdAtIso)}</span>
                        {isMine && <Check className="w-3 h-3 text-emerald-700" />}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Thread Reply Composer */}
            {canManage || (activeThread.senderType === 'member' && activeThread.status !== 'resolved') ? (
              <form
                onSubmit={handleSendThreadReply}
                className="px-3 sm:px-4 py-2.5 bg-white border-t border-[#E7E2D8] flex items-end gap-2 shrink-0"
              >
                <div className="flex-1 bg-[#F3F1EC] rounded-3xl px-4 py-2 flex items-center focus-within:ring-2 focus-within:ring-emerald-900/20">
                  <textarea
                    rows={1}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendThreadReply();
                      }
                    }}
                    maxLength={500}
                    placeholder="Nhập tin nhắn phản hồi..."
                    disabled={sendingReply}
                    className="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none resize-none max-h-24 leading-snug"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingReply || replyDraft.trim().length < 2}
                  aria-label="Gửi phản hồi"
                  className="w-10 h-10 rounded-full bg-[#065039] text-white hover:bg-emerald-800 disabled:opacity-40 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="px-4 py-3 bg-white border-t border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 shrink-0">
                <span>Cuộc trao đổi này đã được đánh dấu hoàn tất.</span>
                <button
                  type="button"
                  onClick={() => setComposeModalOpen(true)}
                  className="font-semibold text-emerald-900 hover:underline cursor-pointer"
                >
                  + Mở cuộc trò chuyện mới
                </button>
              </div>
            )}
          </>
        )}

        {/* -------------------------------------------------------------------
         * MODE C: DIRECT CONFIDENTIAL MESSAGE TO BAN QUẢN TRỊ (GUEST / FIRST THREAD)
         * ------------------------------------------------------------------- */}
        {activeConv.kind === 'bqt_guest' && (
          <>
            <header className="h-[60px] px-3 sm:px-4 bg-white border-b border-[#E7E2D8] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowChat(false)}
                  aria-label="Quay lại danh sách hộp thư"
                  className="md:hidden w-9 h-9 -ml-1 rounded-full hover:bg-[#F3F1EC] flex items-center justify-center text-stone-700 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="w-9 h-9 rounded-full bg-emerald-900 text-amber-100 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-sans font-semibold text-sm sm:text-[15px] text-stone-950 truncate leading-tight">
                    Ban Quản trị Tộc Phả
                  </h2>
                  <p className="text-[11px] text-stone-500 truncate">
                    Kênh tiếp nhận riêng tư · Chỉ Quản lý &amp; Admin đọc được
                  </p>
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="max-w-lg mx-auto space-y-4">
                <div className="bg-white border border-[#E7E2D8] rounded-2xl rounded-bl-sm p-4 text-sm text-stone-700 leading-relaxed shadow-2xs">
                  <p className="font-semibold text-emerald-950 mb-1">
                    Chào mừng đến Hộp thư Ban Quản trị Đinh Xuân Tộc Phả
                  </p>
                  <p className="text-xs sm:text-sm text-stone-600">
                    Anh/chị có thể nhắn riêng để báo bổ sung thành viên mới, đính chính ngày giỗ hoặc xin xác thực tài khoản.
                    {!isSignedIn &&
                      ' Nếu muốn nhắn tin 2 chiều và xem lịch sử phản hồi ngay trong ứng dụng, hãy đăng nhập bằng Google.'}
                  </p>
                  {!isSignedIn && (
                    <button
                      type="button"
                      onClick={() => void onSignIn()}
                      className="mt-3 px-3.5 py-2 rounded-full bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                    >
                      Đăng nhập Google để chat 2 chiều
                    </button>
                  )}
                </div>

                <form
                  onSubmit={handleCreatePrivateThread}
                  className="bg-white border border-[#E7E2D8] rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs"
                >
                  <p className="text-xs font-semibold text-stone-800">
                    Gửi lời nhắn riêng tới Quản lý &amp; Admin
                  </p>

                  {!isSignedIn && (
                    <input
                      type="text"
                      value={inboxName}
                      onChange={(e) => setInboxName(e.target.value)}
                      maxLength={80}
                      placeholder="Họ và tên người gửi *"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                    />
                  )}

                  <input
                    type="text"
                    value={inboxContact}
                    onChange={(e) => setInboxContact(e.target.value)}
                    maxLength={160}
                    placeholder={user?.email || 'Số điện thoại / Zalo hoặc Email để BQT liên hệ lại'}
                    className="w-full h-10 px-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                  />

                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={inboxSubject}
                      onChange={(e) => setInboxSubject(e.target.value)}
                      maxLength={120}
                      placeholder="Chủ đề trao đổi *"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_TOPICS.map((topic) => (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => setInboxSubject(topic)}
                          className="px-2.5 py-1 rounded-full bg-[#F3F1EC] hover:bg-emerald-950/[0.08] text-[11px] text-stone-700 cursor-pointer transition-colors"
                        >
                          {topic}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={4}
                    value={inboxBody}
                    onChange={(e) => setInboxBody(e.target.value)}
                    maxLength={1000}
                    placeholder="Nhập nội dung chi tiết cần báo với Ban Quản trị *"
                    className="w-full p-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900 resize-y"
                  />

                  {inboxNotice && (
                    <p
                      role="status"
                      className={`text-xs px-3 py-2 rounded-xl border ${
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
                    disabled={sendingInbox || (!isSignedIn && !communitySettings.allowGuestPrivateInbox)}
                    className="w-full h-11 rounded-full bg-[#065039] text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>{sendingInbox ? 'Đang gửi...' : 'Gửi tới Ban Quản trị'}</span>
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </main>

      {/* =====================================================================
       * MODAL: SOẠN TIN NHẮN MỚI TỚI BAN QUẢN TRỊ (MESSENGER COMPOSE SHEET)
       * ===================================================================== */}
      {composeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compose-bqt-title"
          onClick={() => setComposeModalOpen(false)}
        >
          <form
            onSubmit={handleCreatePrivateThread}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-white border border-[#E7E2D8] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
          >
            <div className="px-5 py-3.5 border-b border-[#EFECE4] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <h2 id="compose-bqt-title" className="font-sans font-semibold text-base text-stone-950">
                  Tin nhắn mới tới Ban Quản trị
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setComposeModalOpen(false)}
                aria-label="Đóng hộp thoại soạn tin"
                className="w-8 h-8 rounded-full hover:bg-[#F3F1EC] flex items-center justify-center text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto">
              <p className="text-xs text-stone-500 leading-relaxed">
                Nội dung được gửi riêng tới Quản lý &amp; Admin dòng họ.
                {isSignedIn
                  ? ' Anh/chị sẽ trao đổi 2 chiều ngay trong danh sách Hộp thư sau khi gửi.'
                  : ' Đăng nhập Google nếu muốn theo dõi phản hồi 2 chiều ngay trong ứng dụng.'}
              </p>

              {!isSignedIn && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">
                    Họ và tên người gửi *
                  </label>
                  <input
                    type="text"
                    value={inboxName}
                    onChange={(e) => setInboxName(e.target.value)}
                    maxLength={80}
                    placeholder="Ví dụ: Đinh Xuân Hòa"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">
                  Zalo / Số điện thoại hoặc Email liên hệ lại
                </label>
                <input
                  type="text"
                  value={inboxContact}
                  onChange={(e) => setInboxContact(e.target.value)}
                  maxLength={160}
                  placeholder={user?.email || 'Ví dụ: Zalo 09xx.xxx.xxx'}
                  className="w-full h-10 px-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-stone-700">Chủ đề *</label>
                <input
                  type="text"
                  value={inboxSubject}
                  onChange={(e) => setInboxSubject(e.target.value)}
                  maxLength={120}
                  placeholder="Ví dụ: Bổ sung thành viên mới / Đính chính ngày giỗ"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TOPICS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setInboxSubject(topic)}
                      className="px-2.5 py-1 rounded-full bg-[#F3F1EC] hover:bg-emerald-950/[0.08] text-[11px] text-stone-700 cursor-pointer transition-colors"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-stone-700">Nội dung tin nhắn *</label>
                  <span className="font-mono text-stone-400 tabular-nums">
                    {inboxBody.length}/1000
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={inboxBody}
                  onChange={(e) => setInboxBody(e.target.value)}
                  maxLength={1000}
                  placeholder="Nhập thông tin chi tiết cần gửi tới Ban Quản trị..."
                  className="w-full p-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 leading-relaxed focus:outline-none focus:border-emerald-900 resize-y"
                />
              </div>

              {inboxNotice && (
                <p
                  role="status"
                  className={`text-xs px-3 py-2 rounded-xl border ${
                    inboxNotice.tone === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {inboxNotice.text}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 pb-safe border-t border-[#EFECE4] bg-[#FAF8F4] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposeModalOpen(false)}
                className="h-10 px-4 rounded-full border border-[#DCD6CA] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={sendingInbox || (!isSignedIn && !communitySettings.allowGuestPrivateInbox)}
                className="h-10 px-5 rounded-full bg-[#065039] text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{sendingInbox ? 'Đang gửi...' : 'Gửi tin nhắn'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
       * MODAL: TÙY CHỈNH HỘP THƯ & KIỂM DUYỆT (ADMIN / QUẢN LÝ)
       * ===================================================================== */}
      {settingsModalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inbox-settings-title"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl bg-white border border-[#E7E2D8] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
          >
            <div className="px-5 py-3.5 border-b border-[#EFECE4] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <h2 id="inbox-settings-title" className="font-sans font-semibold text-base text-stone-950">
                  Tùy chỉnh Hộp thư &amp; Phòng trò chuyện
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                aria-label="Đóng cài đặt hộp thư"
                className="w-8 h-8 rounded-full hover:bg-[#F3F1EC] flex items-center justify-center text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto text-sm">
              {/* Group 1: Quyền gửi & Kiểm duyệt */}
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
                  1. Quyền gửi &amp; Phê duyệt lời nhắn
                </p>

                <div className="rounded-xl border border-[#E7E2D8] divide-y divide-[#F2EFE9] bg-[#FAF8F4]/60">
                  <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-semibold text-stone-900">
                        Cho phép Khách gửi lời nhắn vào phòng chung
                      </p>
                      <p className="text-xs text-stone-500">
                        Người chưa đăng nhập Google vẫn có thể gửi lời chúc, hỏi thăm dòng họ.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsDraft.allowGuestChat}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, allowGuestChat: e.target.checked }))
                      }
                      className="mt-1 w-4 h-4 accent-emerald-900 rounded shrink-0 cursor-pointer"
                    />
                  </label>

                  <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer bg-emerald-950/[0.03]">
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-semibold text-emerald-950">
                        Cho phép gửi lên phòng chung không cần phê duyệt
                      </p>
                      <p className="text-xs text-stone-600">
                        Khi bật, lời nhắn của Khách sẽ hiển thị ngay lập tức mà không phải chờ Quản lý / Admin duyệt.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsDraft.guestAutoApprove}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, guestAutoApprove: e.target.checked }))
                      }
                      className="mt-1 w-4 h-4 accent-emerald-900 rounded shrink-0 cursor-pointer"
                    />
                  </label>

                  <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-semibold text-stone-900">
                        Cho phép Khách gửi thư riêng Ban Quản trị
                      </p>
                      <p className="text-xs text-stone-500">
                        Khách có thể báo bổ sung hồ sơ, đính chính ngày giỗ vào hộp thư bảo mật.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsDraft.allowGuestPrivateInbox}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({
                          ...d,
                          allowGuestPrivateInbox: e.target.checked,
                        }))
                      }
                      className="mt-1 w-4 h-4 accent-emerald-900 rounded shrink-0 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">
                      Giãn cách gửi tin Khách (chống spam)
                    </label>
                    <select
                      value={settingsDraft.guestCooldownSeconds}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({
                          ...d,
                          guestCooldownSeconds: Number(e.target.value),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-xs sm:text-sm text-stone-900 cursor-pointer"
                    >
                      <option value={0}>Không giới hạn (0 giây)</option>
                      <option value={15}>15 giây / lần gửi</option>
                      <option value={30}>30 giây / lần gửi</option>
                      <option value={60}>60 giây / lần gửi (Khuyên dùng)</option>
                      <option value={120}>2 phút / lần gửi</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">
                      Giới hạn độ dài mỗi lời nhắn
                    </label>
                    <select
                      value={settingsDraft.maxMessageLength}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({
                          ...d,
                          maxMessageLength: Number(e.target.value),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-xs sm:text-sm text-stone-900 cursor-pointer"
                    >
                      <option value={300}>Ngắn gọn (tối đa 300 ký tự)</option>
                      <option value={500}>Tiêu chuẩn (tối đa 500 ký tự)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Group 2: Giao diện & Nội dung phòng */}
              <div className="space-y-3 pt-1 border-t border-[#F2EFE9]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900 pt-2">
                  2. Giao diện &amp; Hiển thị phòng trò chuyện
                </p>

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">
                      Tên phòng trò chuyện chung
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.groupRoomName}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, groupRoomName: e.target.value }))
                      }
                      maxLength={60}
                      placeholder="Phòng Giao lưu Dòng họ"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">
                      Lời chào / Nội quy ngắn đầu phòng (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.welcomeNotice}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, welcomeNotice: e.target.value }))
                      }
                      maxLength={200}
                      placeholder="Ví dụ: Kính chúc bà con dòng họ Đinh Xuân sức khỏe, hòa thuận, gắn kết..."
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[#E7E2D8] divide-y divide-[#F2EFE9] bg-[#FAF8F4]/60">
                  <label className="p-3 flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs sm:text-sm text-stone-800">
                      Hiển thị dải ảnh đại diện truy cập nhanh (kiểu Messenger)
                    </span>
                    <input
                      type="checkbox"
                      checked={settingsDraft.showQuickPeopleStrip}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, showQuickPeopleStrip: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-900 rounded shrink-0 cursor-pointer"
                    />
                  </label>
                  <label className="p-3 flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs sm:text-sm text-stone-800">
                      Hiển thị thanh Thông báo ghim ở đầu phòng chat
                    </span>
                    <input
                      type="checkbox"
                      checked={settingsDraft.showPinnedBanner}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, showPinnedBanner: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-900 rounded shrink-0 cursor-pointer"
                    />
                  </label>
                  <label className="p-3 flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs sm:text-sm text-stone-800">
                      Bong bóng tin nhắn gọn (xem được nhiều dòng hơn)
                    </span>
                    <input
                      type="checkbox"
                      checked={settingsDraft.compactBubbles}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, compactBubbles: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-900 rounded shrink-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Quick Bulk Moderation Action */}
              {pendingCount > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-amber-950">
                    Đang có <strong>{pendingCount} lời nhắn</strong> chờ phê duyệt.
                  </div>
                  <button
                    type="button"
                    disabled={approvingAllPending}
                    onClick={async () => {
                      setApprovingAllPending(true);
                      try {
                        const pendingIds = messages
                          .filter((m) => m.status === 'pending')
                          .map((m) => m.id);
                        for (const id of pendingIds) {
                          await onModerateMessage(id, { status: 'approved' });
                        }
                      } finally {
                        setApprovingAllPending(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-full bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                  >
                    {approvingAllPending ? 'Đang duyệt...' : `Duyệt tất cả (${pendingCount})`}
                  </button>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 pb-safe border-t border-[#EFECE4] bg-[#FAF8F4] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSettingsDraft({ ...DEFAULT_COMMUNITY_SETTINGS })}
                className="text-xs font-medium text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                Khôi phục mặc định
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(false)}
                  className="h-9 px-4 rounded-full border border-[#DCD6CA] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={async () => {
                    setSavingSettings(true);
                    try {
                      await onSaveCommunitySettings(settingsDraft);
                      setSettingsModalOpen(false);
                    } finally {
                      setSavingSettings(false);
                    }
                  }}
                  className="h-9 px-5 rounded-full bg-[#065039] text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {savingSettings ? 'Đang lưu...' : 'Lưu tùy chỉnh'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
