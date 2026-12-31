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
  Copy,
  EyeOff,
  KeyRound,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Smile,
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
  buildDmPairKey,
  checkGuestCooldown,
  DEFAULT_COMMUNITY_SETTINGS,
  encodeDmContactInfo,
  getThreadLatestActivityIso,
  isDmThreadParticipant,
  isInboxThreadUnreadForUser,
  markGuestPostTimestamp,
  parseDmThreadMeta,
  resolveContactPresence,
  sanitizeMessageText,
  type CommunityInboxSettings,
  type PresenceDisplay,
  type PresenceTier,
  type ThreadReadStateMap,
  type UserPresenceRecord,
} from '../utils/v54Tools';
import {
  isUserAuthVerified,
  type RegisteredChatContact,
  type ResolvedUserIdentity,
} from '../utils/rbacTools';
import { normalizeTextVi } from '../utils/lineage';
import { formatMessagePreview, isEmojiOnlyMessage } from '../utils/emojiStickers';
import { ClanEmblem } from './ClanEmblem';
import { ChatRichMessageBubble, EmojiStickerPicker } from './EmojiStickerPicker';
import { MemberAvatar } from './MemberAvatar';
import { isGuestTicketId } from '../lib/v54Service';

interface CommunityHubViewProps {
  messages: ClanMessage[];
  inboxThreads: InboxThread[];
  members?: Member[];
  registeredContacts?: RegisteredChatContact[];
  presenceRecords?: UserPresenceRecord[];
  currentIdentity?: ResolvedUserIdentity | null;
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
  onLookupGuestTicket?: (code: string) => Promise<InboxThread | null>;
  onReplyInboxThread: (threadId: string, replyText: string) => Promise<void>;
  onUpdateInboxStatus: (threadId: string, status: InboxThreadStatus) => Promise<void>;
  onDeleteInboxThread: (threadId: string) => Promise<void>;
  inboxReadMap?: ThreadReadStateMap;
  onMarkThreadRead?: (threadId: string, activityIso?: string) => void;
  onSelectProfile: (memberId: string) => void;
  onSignIn: () => Promise<void>;
}

type ActiveConversation =
  | { kind: 'group' }
  | { kind: 'bqt_guest' }
  | { kind: 'thread'; threadId: string }
  | { kind: 'dm_draft'; contact: RegisteredChatContact };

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
  const cleaned = fullName
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Khách';
  const norm = normalizeTextVi(cleaned);
  if (norm === 'khach tham' || norm === 'khach' || norm.startsWith('khach ')) {
    return 'Khách';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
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
  registeredContacts = [],
  presenceRecords = [],
  currentIdentity = null,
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
  onLookupGuestTicket,
  onReplyInboxThread,
  onUpdateInboxStatus,
  onDeleteInboxThread,
  inboxReadMap = {},
  onMarkThreadRead,
  onSelectProfile,
  onSignIn,
}) => {
  const isSignedIn = isUserAuthVerified(user);
  const myUids = useMemo(() => {
    const s = new Set<string>();
    if (user?.uid) s.add(user.uid);
    for (const u of currentIdentity?.linkedUids ?? []) {
      if (u) s.add(u);
    }
    return s;
  }, [user, currentIdentity]);

  const myCanonicalKey = useMemo(() => {
    if (currentIdentity?.canonicalKey) return currentIdentity.canonicalKey;
    if (verifiedMember?.id) return `member:${verifiedMember.id}`;
    if (user?.uid) return `uid:${user.uid}`;
    return '';
  }, [currentIdentity, verifiedMember, user]);

  const defaultMemberName =
    verifiedMember?.fullName ||
    currentIdentity?.displayName ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    '';

  const myNames = useMemo(() => {
    const names = new Set<string>();
    for (const candidate of [
      verifiedMember?.fullName,
      currentIdentity?.displayName,
      user?.displayName,
      defaultMemberName,
    ]) {
      const clean = (candidate ?? '').trim().toLowerCase();
      if (clean) names.add(clean);
    }
    return names;
  }, [verifiedMember, currentIdentity, user, defaultMemberName]);

  const isThreadUnread = (thread: InboxThread): boolean =>
    isInboxThreadUnreadForUser({
      thread,
      readMap: inboxReadMap,
      selfUids: myUids,
      selfCanonicalKey: myCanonicalKey,
      selfNames: myNames,
      canManage,
    });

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
  const [presenceNowMs, setPresenceNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setPresenceNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const getPresenceForContact = (
    contact?: RegisteredChatContact | null,
    fallbackUid?: string,
    fallbackMemberId?: string
  ): PresenceDisplay => {
    return resolveContactPresence(
      presenceRecords,
      contact
        ? {
            uid: contact.uid,
            linkedUids: contact.linkedUids,
            memberId: contact.memberId,
          }
        : {
            uid: fallbackUid,
            memberId: fallbackMemberId,
          },
      presenceNowMs
    );
  };

  const onlineMembersCount = useMemo(() => {
    let count = 0;
    for (const c of registeredContacts) {
      if (getPresenceForContact(c).tier === 'online') count++;
    }
    if (user && !registeredContacts.some((c) => c.uid === user.uid || c.linkedUids.includes(user.uid))) {
      count++;
    }
    return count;
  }, [registeredContacts, presenceRecords, presenceNowMs, user]);

  useEffect(() => {
    setSettingsDraft(communitySettings);
  }, [communitySettings]);

  const roomDisplayName = communitySettings.groupRoomName || DEFAULT_COMMUNITY_SETTINGS.groupRoomName;
  const maxMsgLen = communitySettings.maxMessageLength || 500;
  const cooldownMs = Math.max(0, communitySettings.guestCooldownSeconds) * 1000;

  // Group chat composer state (single clean bottom bar; optional inline guest name editor)
  const [guestName, setGuestName] = useState('');
  const [editingGuestName, setEditingGuestName] = useState(false);
  const [groupDraft, setGroupDraft] = useState('');
  const [pinNewMsg, setPinNewMsg] = useState(false);
  const [sendingGroup, setSendingGroup] = useState(false);
  const [groupToast, setGroupToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Private thread / 1-on-1 DM reply composer
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Zalo-style Emoji & Heritage Sticker Picker state (shared across all 3 chat composers)
  const [emojiPickerTarget, setEmojiPickerTarget] = useState<null | 'group' | 'thread' | 'dm_draft'>(null);
  const groupTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dmDraftTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const insertEmojiIntoDraft = (
    emoji: string,
    currentVal: string,
    setVal: React.Dispatch<React.SetStateAction<string>>,
    ref: React.RefObject<HTMLTextAreaElement | null>,
    maxLen: number
  ) => {
    const el = ref.current;
    if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = (currentVal.slice(0, start) + emoji + currentVal.slice(end)).slice(0, maxLen);
      setVal(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = Math.min(next.length, start + emoji.length);
        el.setSelectionRange(pos, pos);
      });
    } else {
      setVal((prev) => (prev + emoji).slice(0, maxLen));
    }
  };

  // New Private Message Modal / Registered Account Picker
  const [composeModalOpen, setComposeModalOpen] = useState(false);
  const [composeTab, setComposeTab] = useState<'dm' | 'bqt'>('dm');
  const [composeAccountSearch, setComposeAccountSearch] = useState('');
  const [inboxName, setInboxName] = useState('');
  const [inboxContact, setInboxContact] = useState('');
  const [inboxSubject, setInboxSubject] = useState('');
  const [inboxBody, setInboxBody] = useState('');
  const [sendingInbox, setSendingInbox] = useState(false);
  const [inboxNotice, setInboxNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [ticketLookupInput, setTicketLookupInput] = useState('');
  const [lookingUpTicket, setLookingUpTicket] = useState(false);
  const [ticketLookupNotice, setTicketLookupNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [copiedTicketId, setCopiedTicketId] = useState<string | null>(null);
  const [replyErrorToast, setReplyErrorToast] = useState<string | null>(null);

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

  // Approved + own messages (including guest's own pending messages in this session)
  const visibleGroupMessages = useMemo(() => {
    const filtered = messages.filter((m) => {
      if (!canManage) {
        return (
          m.status === 'approved' ||
          (m.senderUid && myUids.has(m.senderUid)) ||
          (!isSignedIn && m.senderType === 'guest' && m.status === 'pending')
        );
      }
      return m.status === groupModerationFilter;
    });
    return [...filtered].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  }, [messages, canManage, groupModerationFilter, myUids, isSignedIn]);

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

  // Helper: resolve partner info for 1-on-1 DM threads
  const getThreadDisplayInfo = (thread: InboxThread) => {
    const dmMeta = parseDmThreadMeta(thread.contactInfo);
    if (!dmMeta) {
      return {
        isDm: false as const,
        title: canManage ? thread.senderName : thread.subject,
        subtitle: canManage ? thread.subject : 'Ban Quản trị Tộc Phả',
        partnerName: canManage ? thread.senderName : 'Ban Quản trị Tộc Phả',
        partnerMember: canManage ? resolveMember(undefined, thread.senderName) : undefined,
      };
    }
    const iAmSender =
      (thread.senderUid && myUids.has(thread.senderUid)) ||
      (myCanonicalKey && dmMeta.fromKey.toLowerCase() === myCanonicalKey.toLowerCase());
    const partnerKey = iAmSender ? dmMeta.toKey : dmMeta.fromKey;
    const matchedContact = registeredContacts.find(
      (c) =>
        c.key.toLowerCase() === partnerKey.toLowerCase() ||
        (dmMeta.toMemberId && iAmSender && c.memberId === dmMeta.toMemberId)
    );
    const partnerName = iAmSender
      ? matchedContact?.displayName || dmMeta.toName
      : matchedContact?.displayName || thread.senderName;
    const partnerMember = resolveMember(
      matchedContact?.memberId || (iAmSender ? dmMeta.toMemberId : undefined),
      partnerName
    );
    return {
      isDm: true as const,
      dmMeta,
      title: partnerName,
      subtitle: 'Nhắn riêng tài khoản',
      partnerName,
      partnerMember,
      partnerContact: matchedContact,
    };
  };

  // Sorted private threads visible to current user (own BQT threads + participated DMs; Guest sees own GT_ 2-way threads)
  const sortedThreads = useMemo(() => {
    const visible = inboxThreads.filter((t) => {
      const dmMeta = parseDmThreadMeta(t.contactInfo);
      if (dmMeta) {
        return isSignedIn && isDmThreadParticipant(t, currentIdentity);
      }
      if (canManage) return true;
      if (isSignedIn) return Boolean(t.senderUid && myUids.has(t.senderUid));
      return t.senderType === 'guest' && isGuestTicketId(t.id);
    });
    return [...visible].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }, [inboxThreads, currentIdentity, canManage, myUids, isSignedIn]);

  const unreadThreadsCount = useMemo(
    () => sortedThreads.filter((t) => isThreadUnread(t)).length,
    [sortedThreads, inboxReadMap, myUids, myCanonicalKey, myNames, canManage]
  );

  // Filtered conversations by search query & list tab
  const filteredThreads = useMemo(() => {
    const q = normalizeTextVi(searchQuery);
    return sortedThreads.filter((t) => {
      if (listTab === 'unread' && !isThreadUnread(t)) return false;
      if (listTab === 'pending') return false;
      if (!q) return true;
      const info = getThreadDisplayInfo(t);
      const lastRep = t.replies[t.replies.length - 1]?.text ?? '';
      const hay = normalizeTextVi(
        [t.senderName, info.title, info.subtitle, t.subject, t.message, lastRep].join(' ')
      );
      return hay.includes(q);
    });
  }, [sortedThreads, searchQuery, listTab, registeredContacts, myUids, myCanonicalKey, myNames, canManage, inboxReadMap]);

  // Searchable registered accounts (signed-in users ONLY — never expose account directory to Guests)
  const matchingRegisteredContacts = useMemo(() => {
    if (!isSignedIn) return [];
    const q = normalizeTextVi(searchQuery);
    if (!q) return [];
    return registeredContacts
      .filter((c) => {
        const hay = normalizeTextVi(
          [
            c.displayName,
            c.memberName ?? '',
            c.memberId ?? '',
            c.emailHint ?? '',
            c.phoneHint ?? '',
            c.role4Tier === 'admin'
              ? 'admin quan tri'
              : c.role4Tier === 'manager'
                ? 'quan ly'
                : 'thanh vien',
          ].join(' ')
        );
        return hay.includes(q);
      })
      .slice(0, 12);
  }, [isSignedIn, registeredContacts, searchQuery]);

  const composeFilteredContacts = useMemo(() => {
    if (!isSignedIn) return [];
    const q = normalizeTextVi(composeAccountSearch);
    if (!q) return registeredContacts.slice(0, 25);
    return registeredContacts
      .filter((c) => {
        const hay = normalizeTextVi(
          [c.displayName, c.memberName ?? '', c.memberId ?? '', c.emailHint ?? '', c.phoneHint ?? ''].join(' ')
        );
        return hay.includes(q);
      })
      .slice(0, 25);
  }, [isSignedIn, registeredContacts, composeAccountSearch]);

  const showGroupRowInList = useMemo(() => {
    if (listTab === 'unread' && !(canManage && pendingCount > 0)) return false;
    const q = normalizeTextVi(searchQuery);
    if (!q) return true;
    const hay = normalizeTextVi(
      `${roomDisplayName} phong giao luu dong ho ca ho ${latestGroupMessage?.content ?? ''} ${latestGroupMessage?.senderName ?? ''}`
    );
    return hay.includes(q);
  }, [listTab, canManage, pendingCount, searchQuery, roomDisplayName, latestGroupMessage]);

  // Top horizontal circular strip: SIGNED-IN REGISTERED ACCOUNTS ONLY (online users prioritized first)
  const quickRegisteredStrip = useMemo(() => {
    if (!isSignedIn) return [];
    const tierRank: Record<PresenceTier, number> = { online: 0, recent: 1, offline: 2 };
    return registeredContacts
      .map((contact) => {
        const existingDm = myCanonicalKey
          ? sortedThreads.find((t) => {
              const meta = parseDmThreadMeta(t.contactInfo);
              return meta && meta.pairKey === buildDmPairKey(myCanonicalKey, contact.key);
            })
          : undefined;
        const presence = getPresenceForContact(contact);
        return {
          contact,
          shortName: getShortFirstName(contact.displayName),
          member: resolveMember(contact.memberId, contact.displayName),
          presence,
          existingThreadId: existingDm?.id,
          hasUnread: existingDm ? isThreadUnread(existingDm) : false,
        };
      })
      .sort((a, b) => tierRank[a.presence.tier] - tierRank[b.presence.tier])
      .slice(0, 12);
  }, [
    isSignedIn,
    registeredContacts,
    sortedThreads,
    myCanonicalKey,
    memberById,
    memberByLowerName,
    inboxReadMap,
    myUids,
    myNames,
    canManage,
    presenceRecords,
    presenceNowMs,
  ]);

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

  // Automatically mark the currently open private thread as read whenever viewed or updated
  useEffect(() => {
    if (activeConv.kind !== 'thread' || !activeThread) return;
    const latestIso = getThreadLatestActivityIso(activeThread);
    if (isThreadUnread(activeThread) || !inboxReadMap[activeThread.id] || inboxReadMap[activeThread.id] < latestIso) {
      onMarkThreadRead?.(activeThread.id, latestIso);
    }
  }, [
    activeConv.kind,
    activeThread?.id,
    activeThread?.updatedAt,
    activeThread?.replies.length,
    activeThread?.status,
    inboxReadMap,
    onMarkThreadRead,
  ]);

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
    setEmojiPickerTarget(null);
    setGroupToast(null);
    setInboxNotice(null);
    if (next.kind === 'thread') {
      const target = inboxThreads.find((t) => t.id === next.threadId);
      onMarkThreadRead?.(next.threadId, target ? getThreadLatestActivityIso(target) : undefined);
    }
  };

  // Open or start a 1-on-1 Direct Message with a registered account
  const openDirectChatWith = (contact: RegisteredChatContact) => {
    if (!isSignedIn) {
      void onSignIn();
      return;
    }
    if (!communitySettings.allowMemberDirectMessages && !canManage) {
      setGroupToast({
        tone: 'err',
        text: 'Ban Quản trị đang tạm tắt tính năng nhắn riêng giữa các tài khoản.',
      });
      return;
    }
    setComposeModalOpen(false);
    const pairKey = buildDmPairKey(myCanonicalKey || `uid:${user!.uid}`, contact.key);
    const existing = sortedThreads.find((t) => {
      const meta = parseDmThreadMeta(t.contactInfo);
      return meta && meta.pairKey === pairKey;
    });
    if (existing) {
      openConversation({ kind: 'thread', threadId: existing.id });
    } else {
      openConversation({ kind: 'dm_draft', contact });
    }
  };

  // Send first message in a brand-new 1-on-1 DM conversation (supports instant 1-tap sticker)
  const handleSendFirstDmMessage = async (e?: React.FormEvent, overrideContent?: string) => {
    if (e) e.preventDefault();
    if (activeConv.kind !== 'dm_draft' || !isSignedIn) return;
    const rawInput = overrideContent ?? replyDraft;
    const clean = sanitizeMessageText(rawInput, 1000);
    if (clean.length < 1) return;
    const target = activeConv.contact;
    setSendingReply(true);
    try {
      const fromKey = myCanonicalKey || `uid:${user!.uid}`;
      const dmContactInfo = encodeDmContactInfo({
        fromKey,
        toKey: target.key,
        toName: target.displayName,
        toMemberId: target.memberId,
      });
      const codePointLen = Array.from(clean).length;
      const createdId = await onCreateInboxThread({
        senderName: defaultMemberName || 'Thành viên',
        contactInfo: dmContactInfo,
        subject: `Nhắn riêng với ${target.displayName}`,
        message: codePointLen >= 4 ? clean : `${clean}${' '.repeat(4 - codePointLen)}`,
      });
      if (!overrideContent) setReplyDraft('');
      setEmojiPickerTarget(null);
      if (typeof createdId === 'string' && createdId) {
        openConversation({ kind: 'thread', threadId: createdId });
      }
    } finally {
      setSendingReply(false);
    }
  };

  // Submit group chat message (supports instant 1-tap sticker & 1-emoji messages)
  const handleSendGroupMessage = async (e?: React.FormEvent, overrideContent?: string) => {
    if (e) e.preventDefault();
    setGroupToast(null);

    if (!isSignedIn && !communitySettings.allowGuestChat) {
      setGroupToast({
        tone: 'err',
        text: 'Ban Quản trị đang tạm khóa gửi lời nhắn công khai cho Khách. Vui lòng đăng nhập hoặc nhắn riêng BQT.',
      });
      return;
    }

    const senderName = isSignedIn
      ? defaultMemberName || 'Thành viên'
      : sanitizeMessageText(guestName, 80) || 'Khách thăm';
    const rawContent = sanitizeMessageText(overrideContent ?? groupDraft, maxMsgLen);
    const isShortEmoji = isEmojiOnlyMessage(rawContent);
    if (rawContent.length < 1 || (rawContent.length < 2 && !isShortEmoji)) return;
    const content = rawContent;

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
      if (!overrideContent) setGroupDraft('');
      setEmojiPickerTarget(null);
      setPinNewMsg(false);
      setEditingGuestName(false);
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

      if (typeof createdId === 'string' && createdId) {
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

  // Lookup an existing Guest 2-way BQT ticket by its secret GT_... code (e.g. from another device)
  const handleLookupTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onLookupGuestTicket) return;
    setTicketLookupNotice(null);
    const code = ticketLookupInput.trim();
    if (!code) {
      setTicketLookupNotice({ tone: 'err', text: 'Vui lòng dán mã tra cứu hồ sơ (vd: GT_...).' });
      return;
    }
    setLookingUpTicket(true);
    try {
      const found = await onLookupGuestTicket(code);
      if (!found) {
        setTicketLookupNotice({
          tone: 'err',
          text: 'Không tìm thấy cuộc trao đổi nào khớp với mã này. Vui lòng kiểm tra lại.',
        });
        return;
      }
      setTicketLookupInput('');
      openConversation({ kind: 'thread', threadId: found.id });
    } catch (err) {
      setTicketLookupNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Không thể tra cứu mã lúc này.',
      });
    } finally {
      setLookingUpTicket(false);
    }
  };

  const handleCopyTicketCode = (ticketId: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(ticketId);
    }
    setCopiedTicketId(ticketId);
    window.setTimeout(() => {
      setCopiedTicketId((cur) => (cur === ticketId ? null : cur));
    }, 2400);
  };

  // Send reply inside an active private thread (supports instant 1-tap sticker & 1-emoji replies)
  const handleSendThreadReply = async (e?: React.FormEvent, overrideContent?: string) => {
    if (e) e.preventDefault();
    if (!activeThread) return;
    setReplyErrorToast(null);
    const rawClean = sanitizeMessageText(overrideContent ?? replyDraft, 500);
    const isShortEmoji = isEmojiOnlyMessage(rawClean);
    if (rawClean.length < 1 || (rawClean.length < 2 && !isShortEmoji)) return;
    setSendingReply(true);
    try {
      await onReplyInboxThread(activeThread.id, rawClean);
      if (!overrideContent) setReplyDraft('');
      setEmojiPickerTarget(null);
    } catch (err) {
      setReplyErrorToast(
        err instanceof Error ? err.message : 'Không thể gửi phản hồi lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSendingReply(false);
    }
  };

  const renderPersonAvatar = (
    name: string,
    member?: Member,
    sizeClass = 'w-12 h-12 text-sm',
    badge?: PresenceTier | 'lock',
    badgeTitle?: string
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
            title={badgeTitle || 'Đang online'}
            aria-label={badgeTitle || 'Đang online'}
            className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white"
          />
        )}
        {badge === 'recent' && (
          <span
            title={badgeTitle || 'Mới offline'}
            aria-label={badgeTitle || 'Mới offline'}
            className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-stone-400 ring-2 ring-white"
          />
        )}
        {badge === 'offline' && (
          <span
            title={badgeTitle || 'Offline'}
            aria-label={badgeTitle || 'Offline'}
            className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-stone-300 ring-2 ring-white"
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
            {unreadThreadsCount + (canManage ? pendingCount : 0) > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-900 text-white font-mono text-[11px] font-semibold tabular-nums">
                {unreadThreadsCount + (canManage ? pendingCount : 0)}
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
                setComposeTab(
                  isSignedIn &&
                    communitySettings.allowMemberDirectMessages &&
                    registeredContacts.length > 0
                    ? 'dm'
                    : 'bqt'
                );
                setComposeModalOpen(true);
              }}
              aria-label="Soạn tin nhắn riêng mới"
              title="Soạn tin nhắn riêng tới tài khoản hoặc Ban Quản trị"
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
              placeholder="Tìm cuộc trò chuyện, tài khoản..."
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

        {/* Horizontal Quick-Contact Strip: ONLY REGISTERED ACCOUNTS (Click opens 1-on-1 DM!) */}
        {communitySettings.showQuickPeopleStrip && (
        <div className="px-3 pb-3 border-b border-[#F2EFE9] shrink-0">
          <div className="flex items-start gap-3 overflow-x-auto pb-1 no-scrollbar">
            {/* Quick Compose Circle */}
            <button
              type="button"
              onClick={() => {
                setInboxNotice(null);
                setComposeTab(isSignedIn && registeredContacts.length > 0 ? 'dm' : 'bqt');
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
                Tin mới
              </span>
            </button>

            {/* Clan Group Quick Circle (No misleading fake online dot) */}
            <button
              type="button"
              onClick={() => openConversation({ kind: 'group' })}
              title={
                onlineMembersCount > 0
                  ? `${roomDisplayName} · ${onlineMembersCount} tài khoản đang online`
                  : roomDisplayName
              }
              className="flex flex-col items-center gap-1 w-[58px] shrink-0 group cursor-pointer"
            >
              <div className="relative w-12 h-12">
                <ClanEmblem size="md" />
                {onlineMembersCount > 0 && (
                  <span
                    aria-label={`${onlineMembersCount} người đang online`}
                    className="absolute -bottom-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-700 text-white ring-2 ring-white text-[9.5px] font-bold flex items-center justify-center tabular-nums"
                  >
                    {onlineMembersCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-stone-700 truncate w-full text-center font-medium">
                Cả họ
              </span>
            </button>

            {/* Quick BQT shortcut circle for Guests so strip stays balanced and private */}
            {!isSignedIn && (
              <button
                type="button"
                onClick={() => openConversation({ kind: 'bqt_guest' })}
                title="Nhắn riêng Ban Quản trị Tộc Phả"
                className="flex flex-col items-center gap-1 w-[58px] shrink-0 group cursor-pointer"
              >
                <div className="relative w-12 h-12 rounded-full bg-emerald-900 text-amber-100 flex items-center justify-center shadow-xs">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white border border-[#E7E2D8] flex items-center justify-center text-emerald-900">
                    <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                  </span>
                </div>
                <span className="text-[11px] text-stone-700 truncate w-full text-center font-medium">
                  Ban QT
                </span>
              </button>
            )}

            {/* Registered Accounts Only (Signed-in users) — Click starts/opens 1-on-1 private chat */}
            {quickRegisteredStrip.map((item) => (
              <button
                key={item.contact.key}
                type="button"
                onClick={() => openDirectChatWith(item.contact)}
                title={`Nhắn riêng cho ${item.contact.displayName} (${item.presence.label})`}
                className="flex flex-col items-center gap-1 w-[58px] shrink-0 group cursor-pointer"
              >
                {renderPersonAvatar(
                  item.contact.displayName,
                  item.member,
                  'w-12 h-12 text-sm',
                  item.presence.tier,
                  item.presence.label
                )}
                <span className="text-[11px] text-stone-700 truncate w-full text-center font-medium">
                  {item.shortName}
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
                      label:
                        unreadThreadsCount > 0
                          ? `Chưa đọc (${unreadThreadsCount})`
                          : 'Chưa đọc',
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
                        {formatMessagePreview(latestGroupMessage.content)}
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

          {/* Private Inbox & 1-on-1 DM Thread Rows (Signed-in Users + Guest's own 2-way GT_ threads) */}
          {(isSignedIn || filteredThreads.length > 0) &&
            filteredThreads.map((thread) => {
              const isSelected =
                activeConv.kind === 'thread' && activeConv.threadId === thread.id;
              const isUnread = isThreadUnread(thread);
              const info = getThreadDisplayInfo(thread);
              const lastReply = thread.replies[thread.replies.length - 1];
              const isGuestOwned = !isSignedIn && thread.senderType === 'guest' && isGuestTicketId(thread.id);
              const previewSender = lastReply
                ? (isGuestOwned && lastReply.senderRole === 'member') ||
                  myNames.has(lastReply.senderName.trim().toLowerCase())
                  ? 'Bạn'
                  : getShortFirstName(lastReply.senderName)
                : isGuestOwned || (thread.senderUid && myUids.has(thread.senderUid))
                ? 'Bạn'
                : getShortFirstName(thread.senderName);
              const previewText = lastReply ? lastReply.text : thread.message;

              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => openConversation({ kind: 'thread', threadId: thread.id })}
                  className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer relative ${
                    isSelected ? 'bg-emerald-950/[0.06]' : 'hover:bg-[#FAF8F4]'
                  }`}
                >
                  {isUnread && (
                    <span
                      aria-label="Tin chưa đọc"
                      className="w-2 h-2 rounded-full bg-emerald-700 shrink-0 -ml-1.5"
                    />
                  )}

                  {info.isDm || canManage ? (() => {
                    const dmPresence = info.isDm
                      ? getPresenceForContact(
                          info.partnerContact,
                          thread.senderUid && !myUids.has(thread.senderUid) ? thread.senderUid : undefined,
                          info.partnerMember?.id
                        )
                      : null;
                    return renderPersonAvatar(
                      info.partnerName,
                      info.partnerMember,
                      'w-12 h-12 text-sm',
                      dmPresence ? dmPresence.tier : 'lock',
                      dmPresence?.label
                    );
                  })() : (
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
                        {info.title}
                      </span>
                      <span
                        className={`text-[11px] tabular-nums shrink-0 ${
                          isUnread ? 'font-semibold text-emerald-800' : 'text-stone-400'
                        }`}
                      >
                        {formatMessengerTime(thread.updatedAt || thread.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-900/80 truncate">{info.subtitle}</p>
                    <p
                      className={`text-[13px] truncate mt-0.5 ${
                        isUnread ? 'font-semibold text-stone-900' : 'text-stone-500'
                      }`}
                    >
                      {previewSender}: {formatMessagePreview(previewText)}
                    </p>
                  </div>
                </button>
              );
            })}

          {/* Matching Registered Accounts from Search — Click to open 1-on-1 DM immediately */}
          {matchingRegisteredContacts.length > 0 && (
            <div className="py-1.5">
              <p className="px-4 py-1 text-[10.5px] font-bold uppercase tracking-wider text-emerald-900/80 bg-[#FAF8F4]">
                Tài khoản đã đăng ký ({matchingRegisteredContacts.length})
              </p>
              {matchingRegisteredContacts.map((contact) => {
                const mem = resolveMember(contact.memberId, contact.displayName);
                const presence = getPresenceForContact(contact);
                const roleLabel =
                  contact.role4Tier === 'admin'
                    ? 'Quản trị viên'
                    : contact.role4Tier === 'manager'
                      ? 'Ban Quản lý'
                      : 'Thành viên đã đăng ký';
                return (
                  <button
                    key={`search_acct_${contact.key}`}
                    type="button"
                    onClick={() => openDirectChatWith(contact)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-emerald-50/60 transition-colors cursor-pointer"
                  >
                    {renderPersonAvatar(
                      contact.displayName,
                      mem,
                      'w-10 h-10 text-xs',
                      presence.tier,
                      presence.label
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-semibold text-stone-900 truncate">
                        {contact.displayName}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate">
                        <span className={presence.tier === 'online' ? 'text-emerald-700 font-medium' : ''}>
                          {presence.label}
                        </span>
                        {' · '}
                        {roleLabel}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-900/10 text-emerald-950 text-[11px] font-semibold shrink-0">
                      Nhắn riêng
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Empty search state */}
          {!showGroupRowInList &&
            filteredThreads.length === 0 &&
            matchingRegisteredContacts.length === 0 && (
              <div className="px-6 py-12 text-center space-y-2">
                <MessageSquare className="w-7 h-7 text-stone-300 mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-stone-700">
                  Không tìm thấy cuộc trò chuyện hoặc tài khoản
                </p>
                <p className="text-xs text-stone-400">
                  Chỉ các tài khoản đã đăng ký mới xuất hiện để nhắn tin riêng.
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
                        {(() => {
                          const preview = formatMessagePreview(pinnedGroupMessages[0].content);
                          return pinnedExpanded
                            ? preview
                            : preview.slice(0, 110) + (preview.length > 110 ? '…' : '');
                        })()}
                      </span>
                    </div>
                  </div>
                  {(pinnedGroupMessages.length > 1 ||
                    formatMessagePreview(pinnedGroupMessages[0].content).length > 110) && (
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
                        <strong className="text-stone-900">{pm.senderName}:</strong>{' '}
                        {formatMessagePreview(pm.content)}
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
                  const isOwn = Boolean(msg.senderUid && myUids.has(msg.senderUid));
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

                          {/* Chat Bubble (Supports Heritage Stickers, Enlarged Emojis & Text) */}
                          <ChatRichMessageBubble
                            text={msg.content}
                            isOwn={isOwn}
                            compact={communitySettings.compactBubbles}
                            isPinned={Boolean(msg.isPinned)}
                            pinnedHeader={
                              msg.isPinned ? (
                                <div
                                  className={`flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider mb-1 ${
                                    isOwn ? 'text-amber-200' : 'text-amber-800'
                                  }`}
                                >
                                  <Pin className="w-3 h-3" aria-hidden="true" />
                                  <span>Thông báo ghim</span>
                                </div>
                              ) : undefined
                            }
                          />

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

            {/* Clean Single-Row Messenger / Zalo Bottom Composer (with Emoji & Heritage Sticker Picker) */}
            <form
              onSubmit={handleSendGroupMessage}
              className="relative px-3 sm:px-4 py-2.5 bg-white border-t border-[#E7E2D8] shrink-0"
            >
              <EmojiStickerPicker
                open={emojiPickerTarget === 'group'}
                onClose={() => setEmojiPickerTarget(null)}
                disabled={sendingGroup || (!isSignedIn && !communitySettings.allowGuestChat)}
                onSelectEmoji={(em) =>
                  insertEmojiIntoDraft(em, groupDraft, setGroupDraft, groupTextareaRef, maxMsgLen)
                }
                onSelectSticker={(token) => {
                  void handleSendGroupMessage(undefined, token);
                }}
              />

              {!isSignedIn && editingGuestName && (
                <div className="mb-2 flex items-center gap-2 text-xs">
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    maxLength={80}
                    autoFocus
                    placeholder="Nhập tên hiển thị của quý khách (vd: Đinh Xuân Nam)..."
                    className="flex-1 h-8 px-3 rounded-full bg-[#FAF8F4] border border-emerald-800/40 text-xs text-stone-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingGuestName(false)}
                    className="h-8 px-3 rounded-full bg-emerald-900 text-white font-semibold cursor-pointer"
                  >
                    Xong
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
                        : 'bg-[#F3F1EC] text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <Pin className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  data-emoji-picker-trigger="true"
                  data-testid="group-emoji-trigger"
                  disabled={sendingGroup || (!isSignedIn && !communitySettings.allowGuestChat)}
                  onClick={() =>
                    setEmojiPickerTarget((cur) => (cur === 'group' ? null : 'group'))
                  }
                  title="Chọn biểu tượng cảm xúc & Sticker dòng họ"
                  aria-label="Chọn biểu tượng cảm xúc và sticker"
                  aria-expanded={emojiPickerTarget === 'group'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40 ${
                    emojiPickerTarget === 'group'
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#F3F1EC] text-stone-600 hover:text-emerald-900 hover:bg-[#E7E2D8]'
                  }`}
                >
                  <Smile className="w-5 h-5" aria-hidden="true" />
                </button>

                <div className="flex-1 bg-[#F3F1EC] rounded-3xl px-4 py-2 flex items-center gap-2 focus-within:ring-2 focus-within:ring-emerald-900/20">
                  <textarea
                    ref={groupTextareaRef}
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
                  {!isSignedIn && (
                    <button
                      type="button"
                      onClick={() => setEditingGuestName((v) => !v)}
                      title="Đổi tên hiển thị khi gửi tin"
                      className="text-[11px] font-medium text-stone-500 hover:text-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {guestName.trim() ? getShortFirstName(guestName) : 'Đặt tên'}
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    sendingGroup ||
                    (groupDraft.trim().length < 2 && !isEmojiOnlyMessage(groupDraft)) ||
                    (!isSignedIn && !communitySettings.allowGuestChat)
                  }
                  aria-label="Gửi tin nhắn"
                  className="w-10 h-10 rounded-full bg-[#065039] text-white hover:bg-emerald-800 disabled:opacity-40 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {!isSignedIn && (
                <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-stone-400">
                  <span>
                    Đang gửi với tên:{' '}
                    <strong className="text-stone-600">{guestName.trim() || 'Khách thăm'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="font-semibold text-emerald-900 hover:underline cursor-pointer"
                  >
                    Đăng nhập để nhắn riêng
                  </button>
                </div>
              )}
            </form>
          </>
        )}

        {/* -------------------------------------------------------------------
         * MODE B: PRIVATE 2-WAY THREAD OR 1-ON-1 DIRECT CHAT BETWEEN ACCOUNTS
         * ------------------------------------------------------------------- */}
        {activeConv.kind === 'thread' && activeThread && (() => {
          const threadInfo = getThreadDisplayInfo(activeThread);
          return (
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
                {threadInfo.isDm || canManage ? (() => {
                  const activeDmPresence = threadInfo.isDm
                    ? getPresenceForContact(
                        threadInfo.partnerContact,
                        activeThread.senderUid && !myUids.has(activeThread.senderUid)
                          ? activeThread.senderUid
                          : undefined,
                        threadInfo.partnerMember?.id
                      )
                    : null;
                  return renderPersonAvatar(
                    threadInfo.partnerName,
                    threadInfo.partnerMember,
                    'w-9 h-9 text-xs',
                    activeDmPresence ? activeDmPresence.tier : undefined,
                    activeDmPresence?.label
                  );
                })() : (
                  <div className="w-9 h-9 rounded-full bg-emerald-900 text-amber-100 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="font-sans font-semibold text-sm sm:text-[15px] text-stone-950 truncate leading-tight">
                    {threadInfo.title}
                  </h2>
                  {(() => {
                    const activeDmPresence = threadInfo.isDm
                      ? getPresenceForContact(
                          threadInfo.partnerContact,
                          activeThread.senderUid && !myUids.has(activeThread.senderUid)
                            ? activeThread.senderUid
                            : undefined,
                          threadInfo.partnerMember?.id
                        )
                      : null;
                    return (
                      <p className="text-[11px] text-stone-500 truncate flex items-center gap-1">
                        {activeDmPresence ? (
                          <>
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                activeDmPresence.tier === 'online'
                                  ? 'bg-emerald-500'
                                  : activeDmPresence.tier === 'recent'
                                    ? 'bg-stone-400'
                                    : 'bg-stone-300'
                              }`}
                            />
                            <span
                              className={
                                activeDmPresence.tier === 'online'
                                  ? 'text-emerald-700 font-medium truncate'
                                  : 'truncate'
                              }
                            >
                              {activeDmPresence.label}
                            </span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3 text-emerald-800 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {canManage
                                ? activeThread.contactInfo || activeThread.subject
                                : 'Riêng tư với Ban Quản trị'}
                            </span>
                          </>
                        )}
                      </p>
                    );
                  })()}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {threadInfo.partnerMember && (
                  <button
                    type="button"
                    onClick={() => onSelectProfile(threadInfo.partnerMember!.id)}
                    className="h-8 px-2.5 rounded-full border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-emerald-50 text-xs font-medium text-emerald-950 cursor-pointer"
                  >
                    Hồ sơ
                  </button>
                )}
                {!threadInfo.isDm && canManage ? (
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
                ) : !threadInfo.isDm ? (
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
                ) : null}
              </div>
            </header>

            {/* Thread Bubbles Area */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3"
            >
              {/* Archival Thread Context Banner (with Copyable Lookup Code for Guest 2-Way Threads) */}
              <div className="max-w-md mx-auto rounded-2xl bg-white border border-[#E7E2D8] p-3.5 text-center space-y-1.5 shadow-2xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
                  {threadInfo.isDm ? `Trò chuyện riêng với ${threadInfo.partnerName}` : activeThread.subject}
                </p>
                {!threadInfo.isDm && (
                  <p className="text-xs text-stone-500">
                    Từ <strong className="text-stone-700">{activeThread.senderName}</strong>
                    {activeThread.senderType === 'guest' ? ' (Khách)' : ' (Thành viên)'}
                    {activeThread.contactInfo ? ` · ${activeThread.contactInfo}` : ''}
                  </p>
                )}
                <p className="text-[11px] text-stone-400">
                  {threadInfo.isDm
                    ? 'Cuộc trò chuyện riêng giữa các tài khoản đã đăng ký.'
                    : 'Chỉ người gửi và Ban Quản trị Tộc Phả mới xem được cuộc trò chuyện này.'}
                </p>
                {!isSignedIn && activeThread.senderType === 'guest' && isGuestTicketId(activeThread.id) && (
                  <div className="pt-1.5 mt-1 border-t border-[#F2EFE9] flex flex-col items-center gap-1.5">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-950">
                      <KeyRound className="w-3 h-3 text-emerald-800 shrink-0" aria-hidden="true" />
                      <span>Mã tra cứu:</span>
                      <code className="font-mono font-bold select-all">{activeThread.id}</code>
                      <button
                        type="button"
                        onClick={() => handleCopyTicketCode(activeThread.id)}
                        className="ml-1 inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-emerald-900 hover:underline cursor-pointer"
                      >
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>{copiedTicketId === activeThread.id ? 'Đã chép' : 'Sao chép'}</span>
                      </button>
                    </div>
                    <p className="text-[10.5px] text-stone-500 leading-snug">
                      Phản hồi từ Ban Quản trị sẽ hiện trực tiếp tại đây. Lưu mã trên nếu muốn xem lại trên máy khác.
                    </p>
                  </div>
                )}
              </div>

              {/* Opening Message Bubble */}
              {(() => {
                const isGuestOwnThread =
                  !isSignedIn && activeThread.senderType === 'guest' && isGuestTicketId(activeThread.id);
                const isMine =
                  isGuestOwnThread ||
                  Boolean(activeThread.senderUid && myUids.has(activeThread.senderUid));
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
                      <ChatRichMessageBubble text={activeThread.message} isOwn={isMine} />
                      <span className="px-1 text-[10px] text-stone-400 tabular-nums inline-flex items-center gap-1">
                        <span>
                          {formatDayDivider(activeThread.createdAt)} ·{' '}
                          {formatBubbleTime(activeThread.createdAt)}
                        </span>
                        {isMine && activeThread.replies.length === 0 && (
                          <>
                            <span>·</span>
                            <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                            <span className="text-emerald-800/80 font-medium">Đã gửi tới BQT</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Subsequent Replies as Real Chat Bubbles */}
              {activeThread.replies.map((rep, idx) => {
                const repIsStaff = rep.senderRole === 'admin' || rep.senderRole === 'manager';
                const isGuestOwnThread =
                  !isSignedIn && activeThread.senderType === 'guest' && isGuestTicketId(activeThread.id);
                const isMine = threadInfo.isDm
                  ? rep.senderName === defaultMemberName ||
                    rep.senderName === currentIdentity?.displayName
                  : isGuestOwnThread
                    ? !repIsStaff
                    : canManage
                      ? repIsStaff
                      : !repIsStaff;
                return (
                  <div
                    key={`${activeThread.id}_rep_${idx}`}
                    className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isMine && (
                      <div className="w-8 h-8 rounded-full bg-emerald-900 text-amber-100 flex items-center justify-center shrink-0">
                        {!threadInfo.isDm && repIsStaff ? (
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
                          {!threadInfo.isDm && rep.senderRole === 'admin'
                            ? ' · Admin'
                            : !threadInfo.isDm && rep.senderRole === 'manager'
                            ? ' · Quản lý'
                            : ''}
                        </span>
                      )}
                      <ChatRichMessageBubble text={rep.text} isOwn={isMine} />
                      <span className="px-1 text-[10px] text-stone-400 tabular-nums inline-flex items-center gap-1">
                        <span>{formatBubbleTime(rep.createdAtIso)}</span>
                        {isMine && idx === activeThread.replies.length - 1 && (
                          <>
                            <CheckCheck className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                            <span className="text-emerald-800/80 font-medium">Đã gửi</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {replyErrorToast && (
              <div className="px-4 py-1.5 bg-white border-t border-[#EFECE4] shrink-0">
                <p role="alert" className="text-xs px-3 py-1.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-800">
                  {replyErrorToast}
                </p>
              </div>
            )}

            {/* Thread Reply Composer (Supports Managers, Signed-in Members & Guest GT_ 2-Way Thread Owners) */}
            {canManage ||
            threadInfo.isDm ||
            (activeThread.senderType === 'member' && activeThread.status !== 'resolved') ||
            (!isSignedIn &&
              activeThread.senderType === 'guest' &&
              isGuestTicketId(activeThread.id) &&
              activeThread.status !== 'resolved') ? (
              <form
                onSubmit={handleSendThreadReply}
                className="relative px-3 sm:px-4 py-2.5 bg-white border-t border-[#E7E2D8] flex items-end gap-2 shrink-0"
              >
                <EmojiStickerPicker
                  open={emojiPickerTarget === 'thread'}
                  onClose={() => setEmojiPickerTarget(null)}
                  disabled={sendingReply}
                  onSelectEmoji={(em) =>
                    insertEmojiIntoDraft(em, replyDraft, setReplyDraft, replyTextareaRef, 500)
                  }
                  onSelectSticker={(token) => {
                    void handleSendThreadReply(undefined, token);
                  }}
                />
                <button
                  type="button"
                  data-emoji-picker-trigger="true"
                  data-testid="thread-emoji-trigger"
                  disabled={sendingReply}
                  onClick={() =>
                    setEmojiPickerTarget((cur) => (cur === 'thread' ? null : 'thread'))
                  }
                  title="Chọn biểu tượng cảm xúc & Sticker dòng họ"
                  aria-label="Chọn biểu tượng cảm xúc và sticker"
                  aria-expanded={emojiPickerTarget === 'thread'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40 ${
                    emojiPickerTarget === 'thread'
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#F3F1EC] text-stone-600 hover:text-emerald-900 hover:bg-[#E7E2D8]'
                  }`}
                >
                  <Smile className="w-5 h-5" aria-hidden="true" />
                </button>
                <div className="flex-1 bg-[#F3F1EC] rounded-3xl px-4 py-2 flex items-center focus-within:ring-2 focus-within:ring-emerald-900/20">
                  <textarea
                    ref={replyTextareaRef}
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
                    placeholder={
                      threadInfo.isDm
                        ? `Nhắn tin cho ${threadInfo.partnerName}...`
                        : 'Nhập tin nhắn phản hồi...'
                    }
                    disabled={sendingReply}
                    className="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none resize-none max-h-24 leading-snug"
                  />
                </div>
                <button
                  type="submit"
                  disabled={
                    sendingReply ||
                    (replyDraft.trim().length < 2 && !isEmojiOnlyMessage(replyDraft))
                  }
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
          );
        })()}

        {/* -------------------------------------------------------------------
         * MODE B2: BRAND-NEW 1-ON-1 DIRECT CHAT WITH A REGISTERED ACCOUNT
         * ------------------------------------------------------------------- */}
        {activeConv.kind === 'dm_draft' && (() => {
          const contact = activeConv.contact;
          const partnerMember = resolveMember(contact.memberId, contact.displayName);
          const draftPresence = getPresenceForContact(contact);
          return (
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
                  {renderPersonAvatar(
                    contact.displayName,
                    partnerMember,
                    'w-9 h-9 text-xs',
                    draftPresence.tier,
                    draftPresence.label
                  )}
                  <div className="min-w-0">
                    <h2 className="font-sans font-semibold text-sm sm:text-[15px] text-stone-950 truncate leading-tight">
                      {contact.displayName}
                    </h2>
                    <p className="text-[11px] text-stone-500 truncate flex items-center gap-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          draftPresence.tier === 'online'
                            ? 'bg-emerald-500'
                            : draftPresence.tier === 'recent'
                              ? 'bg-stone-400'
                              : 'bg-stone-300'
                        }`}
                      />
                      <span className={draftPresence.tier === 'online' ? 'text-emerald-700 font-medium' : ''}>
                        {draftPresence.label}
                      </span>
                    </p>
                  </div>
                </div>
                {partnerMember && (
                  <button
                    type="button"
                    onClick={() => onSelectProfile(partnerMember.id)}
                    className="h-8 px-2.5 rounded-full border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-emerald-50 text-xs font-medium text-emerald-950 cursor-pointer shrink-0"
                  >
                    Hồ sơ
                  </button>
                )}
              </header>

              <div className="flex-1 overflow-y-auto px-4 py-10 flex flex-col items-center justify-center text-center space-y-3">
                {renderPersonAvatar(
                  contact.displayName,
                  partnerMember,
                  'w-16 h-16 text-lg',
                  draftPresence.tier,
                  draftPresence.label
                )}
                <div>
                  <p className="font-serif text-lg font-bold text-stone-900">
                    {contact.displayName}
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {contact.role4Tier === 'admin'
                      ? 'Quản trị viên Tộc Phả'
                      : contact.role4Tier === 'manager'
                        ? 'Ban Quản lý Dòng họ'
                        : 'Thành viên đã đăng ký tài khoản'}
                  </p>
                </div>
                <p className="text-xs text-stone-400 max-w-xs">
                  Gửi lời nhắn đầu tiên để bắt đầu cuộc trò chuyện riêng tư với {contact.displayName}.
                </p>
              </div>

              <form
                onSubmit={handleSendFirstDmMessage}
                className="relative px-3 sm:px-4 py-2.5 bg-white border-t border-[#E7E2D8] flex items-end gap-2 shrink-0"
              >
                <EmojiStickerPicker
                  open={emojiPickerTarget === 'dm_draft'}
                  onClose={() => setEmojiPickerTarget(null)}
                  disabled={sendingReply}
                  onSelectEmoji={(em) =>
                    insertEmojiIntoDraft(em, replyDraft, setReplyDraft, dmDraftTextareaRef, 500)
                  }
                  onSelectSticker={(token) => {
                    void handleSendFirstDmMessage(undefined, token);
                  }}
                />
                <button
                  type="button"
                  data-emoji-picker-trigger="true"
                  data-testid="dm-draft-emoji-trigger"
                  disabled={sendingReply}
                  onClick={() =>
                    setEmojiPickerTarget((cur) => (cur === 'dm_draft' ? null : 'dm_draft'))
                  }
                  title="Chọn biểu tượng cảm xúc & Sticker dòng họ"
                  aria-label="Chọn biểu tượng cảm xúc và sticker"
                  aria-expanded={emojiPickerTarget === 'dm_draft'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40 ${
                    emojiPickerTarget === 'dm_draft'
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#F3F1EC] text-stone-600 hover:text-emerald-900 hover:bg-[#E7E2D8]'
                  }`}
                >
                  <Smile className="w-5 h-5" aria-hidden="true" />
                </button>
                <div className="flex-1 bg-[#F3F1EC] rounded-3xl px-4 py-2 flex items-center focus-within:ring-2 focus-within:ring-emerald-900/20">
                  <textarea
                    ref={dmDraftTextareaRef}
                    rows={1}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendFirstDmMessage();
                      }
                    }}
                    maxLength={500}
                    placeholder={`Nhắn tin riêng cho ${contact.displayName}...`}
                    disabled={sendingReply}
                    className="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none resize-none max-h-24 leading-snug"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingReply || replyDraft.trim().length < 1}
                  aria-label="Gửi tin nhắn riêng"
                  className="w-10 h-10 rounded-full bg-[#065039] text-white hover:bg-emerald-800 disabled:opacity-40 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </>
          );
        })()}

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
                      ' Phản hồi từ Ban Quản trị sẽ hiển thị trực tiếp ngay trên thiết bị này kèm Mã tra cứu bảo mật (không bắt buộc đăng nhập Google).'}
                  </p>
                  {!isSignedIn && (
                    <button
                      type="button"
                      onClick={() => void onSignIn()}
                      className="mt-3 px-3.5 py-2 rounded-full bg-emerald-900/10 text-emerald-950 border border-emerald-900/20 text-xs font-medium hover:bg-emerald-900/15 cursor-pointer"
                    >
                      Hoặc đăng nhập Google để đồng bộ mọi thiết bị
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

                {!isSignedIn && onLookupGuestTicket && (
                  <form
                    onSubmit={handleLookupTicketSubmit}
                    className="bg-white border border-[#E7E2D8] rounded-2xl p-4 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <KeyRound className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                      <span>Đã gửi tin trước đó? Tra cứu phản hồi BQT bằng Mã hồ sơ</span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={ticketLookupInput}
                        onChange={(e) => setTicketLookupInput(e.target.value)}
                        placeholder="Dán mã tra cứu (vd: GT_...)"
                        className="flex-1 h-9 px-3 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-xs font-mono text-stone-900 focus:outline-none focus:border-emerald-900"
                      />
                      <button
                        type="submit"
                        disabled={lookingUpTicket}
                        className="h-9 px-3.5 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {lookingUpTicket ? 'Đang tìm...' : 'Mở hội thoại'}
                      </button>
                    </div>
                    {ticketLookupNotice && (
                      <p
                        role="status"
                        className={`text-xs px-3 py-1.5 rounded-xl border ${
                          ticketLookupNotice.tone === 'ok'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {ticketLookupNotice.text}
                      </p>
                    )}
                  </form>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {/* =====================================================================
       * MODAL: SOẠN TIN NHẮN MỚI (CHỌN TÀI KHOẢN ĐÃ ĐĂNG KÝ HOẶC NHẮN BQT)
       * ===================================================================== */}
      {composeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compose-bqt-title"
          onClick={() => setComposeModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-white border border-[#E7E2D8] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
          >
            <div className="px-5 py-3.5 border-b border-[#EFECE4] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <h2 id="compose-bqt-title" className="font-sans font-semibold text-base text-stone-950">
                  Tin nhắn riêng mới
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

            {/* Mode Switcher: Signed-in users get DM + BQT; Guests go directly to BQT */}
            {isSignedIn && (
              <div className="px-5 pt-3 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setComposeTab('dm')}
                  className={`flex-1 h-9 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    composeTab === 'dm'
                      ? 'bg-emerald-950 text-white'
                      : 'bg-[#F3F1EC] text-stone-700 hover:bg-[#E7E2D8]'
                  }`}
                >
                  Nhắn tài khoản ({registeredContacts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setComposeTab('bqt')}
                  className={`flex-1 h-9 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    composeTab === 'bqt'
                      ? 'bg-emerald-950 text-white'
                      : 'bg-[#F3F1EC] text-stone-700 hover:bg-[#E7E2D8]'
                  }`}
                >
                  Nhắn Ban Quản trị
                </button>
              </div>
            )}

            {isSignedIn && composeTab === 'dm' ? (
              <div className="p-5 space-y-3 overflow-y-auto">
                {!isSignedIn ? (
                  <div className="rounded-xl bg-[#FAF8F4] border border-[#E7E2D8] p-4 text-center space-y-2.5">
                    <p className="text-xs text-stone-600">
                      Vui lòng đăng nhập bằng Số điện thoại hoặc Google để nhắn tin riêng 1-1 với các tài khoản khác.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setComposeModalOpen(false);
                        void onSignIn();
                      }}
                      className="px-4 py-2 rounded-full bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      Đăng nhập ngay
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={composeAccountSearch}
                        onChange={(e) => setComposeAccountSearch(e.target.value)}
                        placeholder="Tìm tên thành viên đã có tài khoản..."
                        className="w-full h-9 pl-9 pr-3 rounded-full bg-[#F3F1EC] text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                      />
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#F2EFE9] rounded-xl border border-[#EFECE4]">
                      {composeFilteredContacts.length === 0 ? (
                        <p className="p-6 text-center text-xs text-stone-400">
                          Chưa tìm thấy tài khoản đã đăng ký phù hợp.
                        </p>
                      ) : (
                        composeFilteredContacts.map((contact) => {
                          const mem = resolveMember(contact.memberId, contact.displayName);
                          const presence = getPresenceForContact(contact);
                          return (
                            <button
                              key={`compose_dm_${contact.key}`}
                              type="button"
                              onClick={() => openDirectChatWith(contact)}
                              className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-emerald-50/70 transition-colors cursor-pointer"
                            >
                              {renderPersonAvatar(
                                contact.displayName,
                                mem,
                                'w-9 h-9 text-xs',
                                presence.tier,
                                presence.label
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-stone-900 truncate">
                                  {contact.displayName}
                                </p>
                                <p className="text-[11px] text-stone-500 truncate">
                                  <span className={presence.tier === 'online' ? 'text-emerald-700 font-medium' : ''}>
                                    {presence.label}
                                  </span>
                                  {' · '}
                                  {contact.role4Tier === 'admin'
                                    ? 'Quản trị viên'
                                    : contact.role4Tier === 'manager'
                                      ? 'Ban Quản lý'
                                      : 'Thành viên đã đăng ký'}
                                </p>
                              </div>
                              <span className="text-xs font-semibold text-emerald-900 shrink-0">
                                Nhắn →
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={handleCreatePrivateThread} className="flex flex-col flex-1 overflow-hidden">
                <div className="p-5 space-y-3.5 overflow-y-auto">
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Nội dung được gửi riêng tới Quản lý &amp; Admin dòng họ.
                    {isSignedIn
                      ? ' Anh/chị sẽ trao đổi 2 chiều ngay trong danh sách Hộp thư sau khi gửi.'
                      : ' Đăng nhập nếu muốn theo dõi phản hồi 2 chiều ngay trong ứng dụng.'}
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
            )}
          </div>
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

                  <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-semibold text-stone-900">
                        Cho phép tài khoản nhắn riêng 1-1 với nhau
                      </p>
                      <p className="text-xs text-stone-500">
                        Thành viên đã đăng ký (Email hoặc Số điện thoại) có thể tìm và nhắn riêng trực tiếp cho nhau.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsDraft.allowMemberDirectMessages}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({
                          ...d,
                          allowMemberDirectMessages: e.target.checked,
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
