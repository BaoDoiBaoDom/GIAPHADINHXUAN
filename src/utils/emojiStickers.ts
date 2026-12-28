export interface EmojiCategory {
  id: 'emotions' | 'ceremony' | 'daily' | 'love';
  label: string;
  shortLabel: string;
  icon: string;
  emojis: string[];
}

export interface ClanSticker {
  id: string;
  label: string;
  sublabel: string;
  emoji: string;
  accentEmoji: string;
  tone: 'emerald' | 'crimson' | 'amber' | 'rose' | 'sky' | 'indigo';
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'emotions',
    label: 'Cảm xúc',
    shortLabel: 'Cảm xúc',
    icon: '😊',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣',
      '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘',
      '😗', '🤗', '🤩', '🤔', '😮', '😲', '😢', '😭',
      '🙏', '👍', '👏', '🤝', '🫶', '✌️', '👌', '🎉',
    ],
  },
  {
    id: 'ceremony',
    label: 'Lễ nghi & Chúc',
    shortLabel: 'Lễ nghi',
    icon: '🪷',
    emojis: [
      '🪷', '🏮', '🎋', '🧧', '🌸', '🌺', '🌻', '💐',
      '🎊', '🎇', '🎆', '🕯️', '🍵', '🫖', '🥂', '🏆',
      '🎖️', '🌟', '✨', '🕊️', '🐉', '🦢', '📜', '🏛️',
    ],
  },
  {
    id: 'daily',
    label: 'Đời sống',
    shortLabel: 'Đời sống',
    icon: '☕',
    emojis: [
      '☀️', '🌤️', '🌙', '🌈', '☕', '🍲', '🎂', '🍊',
      '🍉', '🏠', '🏡', '🚗', '✈️', '📸', '🎵', '📖',
      '💼', '🎓', '🩺', '🌿', '🌳', '🍀', '🌾', '⏰',
    ],
  },
  {
    id: 'love',
    label: 'Yêu thương',
    shortLabel: 'Yêu thương',
    icon: '❤️',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🤍', '💖',
      '💗', '💓', '💞', '💕', '❣️', '🫂', '🌹', '🌷',
      '🌼', '💌', '🎀', '💫', '🥳', '🥹', '🙌', '💯',
    ],
  },
];

export const CLAN_STICKERS: ClanSticker[] = [
  {
    id: 'kinh-chao',
    label: 'Kính chào bà con',
    sublabel: 'Chào hỏi thân tình',
    emoji: '🙏',
    accentEmoji: '🪷',
    tone: 'emerald',
  },
  {
    id: 'chuc-suc-khoe',
    label: 'Chúc mạnh khỏe',
    sublabel: 'Bình an trường thọ',
    emoji: '💚',
    accentEmoji: '🌿',
    tone: 'emerald',
  },
  {
    id: 'bach-nien',
    label: 'Bách niên giai lão',
    sublabel: 'Kính chúc các cụ',
    emoji: '🏮',
    accentEmoji: '✨',
    tone: 'crimson',
  },
  {
    id: 'an-khang',
    label: 'An khang thịnh vượng',
    sublabel: 'Lộc phát quanh năm',
    emoji: '🧧',
    accentEmoji: '🌸',
    tone: 'crimson',
  },
  {
    id: 'van-su-nhu-y',
    label: 'Vạn sự như ý',
    sublabel: 'May mắn cát tường',
    emoji: '🌸',
    accentEmoji: '✨',
    tone: 'rose',
  },
  {
    id: 'cam-on',
    label: 'Xin đa tạ',
    sublabel: 'Cảm ơn gia đình',
    emoji: '💐',
    accentEmoji: '🙏',
    tone: 'emerald',
  },
  {
    id: 'chuc-mung',
    label: 'Chúc mừng nhé!',
    sublabel: 'Chia vui cùng họ',
    emoji: '🎉',
    accentEmoji: '🎊',
    tone: 'amber',
  },
  {
    id: 'tuong-nho',
    label: 'Thành kính tưởng nhớ',
    sublabel: 'Tri ân tổ tiên',
    emoji: '🪷',
    accentEmoji: '🕯️',
    tone: 'amber',
  },
  {
    id: 'gio-to',
    label: 'Hướng về Giỗ Tổ',
    sublabel: 'Uống nước nhớ nguồn',
    emoji: '🕯️',
    accentEmoji: '🏛️',
    tone: 'amber',
  },
  {
    id: 'sum-vay',
    label: 'Gia đình sum vầy',
    sublabel: 'Hòa thuận gắn kết',
    emoji: '🏡',
    accentEmoji: '❤️',
    tone: 'emerald',
  },
  {
    id: 'moi-tra',
    label: 'Mời trà cả nhà',
    sublabel: 'Đàm đạo ấm cúng',
    emoji: '🫖',
    accentEmoji: '🍵',
    tone: 'emerald',
  },
  {
    id: 'tuyet-voi',
    label: 'Tuyệt vời quá!',
    sublabel: 'Rất đáng tự hào',
    emoji: '👏',
    accentEmoji: '🌟',
    tone: 'sky',
  },
  {
    id: 'dong-y',
    label: 'Nhất trí ạ',
    sublabel: 'Đồng lòng ủng hộ',
    emoji: '👍',
    accentEmoji: '✅',
    tone: 'emerald',
  },
  {
    id: 'yeu-thuong',
    label: 'Gửi ngàn yêu thương',
    sublabel: 'Tình thân dòng tộc',
    emoji: '❤️',
    accentEmoji: '🫂',
    tone: 'rose',
  },
  {
    id: 'chao-ngay-moi',
    label: 'Chào ngày mới',
    sublabel: 'Một ngày tốt lành',
    emoji: '☀️',
    accentEmoji: '🌼',
    tone: 'amber',
  },
  {
    id: 'ngu-ngon',
    label: 'Chúc cả họ ngủ ngon',
    sublabel: 'Giấc ngủ bình yên',
    emoji: '🌙',
    accentEmoji: '💫',
    tone: 'indigo',
  },
];

const STICKER_BY_ID = new Map<string, ClanSticker>(CLAN_STICKERS.map((s) => [s.id, s]));

const SINGLE_STICKER_RE = /^\[STICKER:([a-z0-9-]+)\]$/;
const INLINE_STICKER_RE = /\[STICKER:([a-z0-9-]+)\]/g;

/**
 * Encodes a whitelisted clan sticker ID into a safe plain-text token
 * that passes existing Firestore string security rules without raw HTML.
 */
export function encodeStickerToken(stickerId: string): string {
  const found = STICKER_BY_ID.get(stickerId);
  if (!found) {
    throw new Error(`Unknown sticker id: ${stickerId}`);
  }
  return `[STICKER:${found.id}]`;
}

/**
 * Parses a message that consists solely of one whitelisted sticker token.
 * Rejects forged IDs, HTML/script payloads, or mixed text.
 */
export function parseSingleStickerToken(text?: string | null): ClanSticker | null {
  if (!text) return null;
  const trimmed = text.trim();
  const match = SINGLE_STICKER_RE.exec(trimmed);
  if (!match) return null;
  return STICKER_BY_ID.get(match[1]) ?? null;
}

/**
 * Converts safe sticker tokens into human-friendly preview text for
 * conversation rows, pinned banners, and notifications.
 */
export function formatMessagePreview(text?: string | null): string {
  if (!text) return '';
  return text.replace(INLINE_STICKER_RE, (raw, id: string) => {
    const sticker = STICKER_BY_ID.get(id);
    if (!sticker) return raw;
    return `${sticker.emoji} ${sticker.label}`;
  });
}

function splitGraphemes(input: string): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(input), (seg) => seg.segment);
  }
  return Array.from(input);
}

const HAS_PICTOGRAPH_RE = /\p{Extended_Pictographic}/u;
const HAS_WORD_OR_PUNCT_RE = /[\p{L}\p{N}]/u;

/**
 * Detects short emoji-only messages (1 to 3 emojis, optional whitespace)
 * so chat bubbles can render them at enlarged Zalo/Messenger scale.
 */
export function isEmojiOnlyMessage(text?: string | null): boolean {
  if (!text) return false;
  const compact = text.replace(/\s+/g, '');
  if (!compact || HAS_WORD_OR_PUNCT_RE.test(compact)) return false;
  const graphemes = splitGraphemes(compact);
  if (graphemes.length < 1 || graphemes.length > 3) return false;
  return graphemes.every((g) => HAS_PICTOGRAPH_RE.test(g));
}

export const STICKER_TONE_STYLES: Record<
  ClanSticker['tone'],
  { card: string; label: string; sub: string }
> = {
  emerald: {
    card: 'bg-emerald-50 border-emerald-200/90',
    label: 'text-emerald-950',
    sub: 'text-emerald-800/80',
  },
  crimson: {
    card: 'bg-rose-50 border-rose-200/90',
    label: 'text-rose-950',
    sub: 'text-rose-800/80',
  },
  amber: {
    card: 'bg-amber-50 border-amber-200/90',
    label: 'text-amber-950',
    sub: 'text-amber-800/80',
  },
  rose: {
    card: 'bg-pink-50 border-pink-200/90',
    label: 'text-rose-950',
    sub: 'text-rose-800/80',
  },
  sky: {
    card: 'bg-sky-50 border-sky-200/90',
    label: 'text-sky-950',
    sub: 'text-sky-800/80',
  },
  indigo: {
    card: 'bg-indigo-50 border-indigo-200/90',
    label: 'text-indigo-950',
    sub: 'text-indigo-800/80',
  },
};
