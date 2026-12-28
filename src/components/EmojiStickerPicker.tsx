import React, { useEffect, useRef, useState } from 'react';
import { Smile, Sticker, X } from 'lucide-react';
import {
  CLAN_STICKERS,
  EMOJI_CATEGORIES,
  encodeStickerToken,
  isEmojiOnlyMessage,
  parseSingleStickerToken,
  STICKER_TONE_STYLES,
  type ClanSticker,
  type EmojiCategory,
} from '../utils/emojiStickers';

const RECENT_EMOJIS_STORAGE_KEY = 'dx_chat_recent_emojis_v1';
const DEFAULT_RECENT_EMOJIS = ['🙏', '❤️', '👍', '😊', '🪷', '🎉', '👏', '💐'];

function loadRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY);
    if (!raw) return DEFAULT_RECENT_EMOJIS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((x): x is string => typeof x === 'string').slice(0, 8);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_RECENT_EMOJIS;
}

function saveRecentEmoji(emoji: string): string[] {
  const current = loadRecentEmojis();
  const next = [emoji, ...current.filter((e) => e !== emoji)].slice(0, 8);
  try {
    localStorage.setItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

interface EmojiStickerPickerProps {
  open: boolean;
  onClose: () => void;
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker: (stickerToken: string, sticker: ClanSticker) => void;
  disabled?: boolean;
  align?: 'left' | 'right';
}

export const EmojiStickerPicker: React.FC<EmojiStickerPickerProps> = ({
  open,
  onClose,
  onSelectEmoji,
  onSelectSticker,
  disabled = false,
  align = 'left',
}) => {
  const [activeTab, setActiveTab] = useState<'emoji' | 'sticker'>('emoji');
  const [activeCategory, setActiveCategory] = useState<EmojiCategory['id']>('emotions');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (target.closest('[data-emoji-picker-trigger="true"]')) return;
      onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const currentCategory =
    EMOJI_CATEGORIES.find((c) => c.id === activeCategory) ?? EMOJI_CATEGORIES[0];

  const handlePickEmoji = (emoji: string) => {
    if (disabled) return;
    setRecentEmojis(saveRecentEmoji(emoji));
    onSelectEmoji(emoji);
  };

  const handlePickSticker = (sticker: ClanSticker) => {
    if (disabled) return;
    const token = encodeStickerToken(sticker.id);
    onSelectSticker(token, sticker);
    onClose();
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Chọn biểu tượng cảm xúc và sticker dòng họ"
      data-testid="emoji-sticker-picker"
      className={`absolute bottom-full mb-2 z-40 w-[min(352px,calc(100vw-24px))] max-h-[min(372px,52dvh)] rounded-2xl bg-white border border-[#DCD6CA] shadow-2xl flex flex-col overflow-hidden ${
        align === 'right' ? 'right-0' : 'left-0'
      }`}
    >
      {/* Top Header Bar */}
      <div className="px-3 py-2 border-b border-[#EFECE4] bg-[#FAF8F4] flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs font-semibold text-stone-800">
          {activeTab === 'emoji' ? 'Biểu tượng cảm xúc' : 'Sticker Dòng họ (chạm để gửi ngay)'}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng cảm xúc"
          className="w-7 h-7 rounded-full hover:bg-stone-200/70 text-stone-600 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Main Content Area */}
      {activeTab === 'emoji' ? (
        <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-2.5">
          {/* Category Quick Selector */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {EMOJI_CATEGORIES.map((cat) => {
              const isSelected = cat.id === currentCategory.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#F3F1EC] text-stone-700 hover:bg-[#E7E2D8]'
                  }`}
                >
                  <span aria-hidden="true">{cat.icon}</span>
                  <span>{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Recently Used Row */}
          {recentEmojis.length > 0 && (
            <div className="space-y-1">
              <p className="px-1 text-[10.5px] font-semibold text-stone-500">Dùng gần đây</p>
              <div className="grid grid-cols-8 gap-0.5">
                {recentEmojis.map((em) => (
                  <button
                    key={`recent_${em}`}
                    type="button"
                    disabled={disabled}
                    onClick={() => handlePickEmoji(em)}
                    aria-label={`Chèn biểu tượng ${em}`}
                    className="h-9 rounded-lg hover:bg-[#F3F1EC] active:scale-95 flex items-center justify-center text-[21px] leading-none transition-transform cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Active Category 8-column Grid */}
          <div className="space-y-1">
            <p className="px-1 text-[10.5px] font-semibold text-stone-500">
              {currentCategory.label}
            </p>
            <div className="grid grid-cols-8 gap-0.5">
              {currentCategory.emojis.map((em) => (
                <button
                  key={`${currentCategory.id}_${em}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => handlePickEmoji(em)}
                  aria-label={`Chèn biểu tượng ${em}`}
                  className="h-9 rounded-lg hover:bg-[#F3F1EC] active:scale-95 flex items-center justify-center text-[21px] leading-none transition-transform cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-2.5">
          <div className="grid grid-cols-3 gap-2">
            {CLAN_STICKERS.map((sticker) => {
              const toneStyle = STICKER_TONE_STYLES[sticker.tone];
              return (
                <button
                  key={sticker.id}
                  type="button"
                  disabled={disabled}
                  data-testid={`sticker-item-${sticker.id}`}
                  onClick={() => handlePickSticker(sticker)}
                  className={`p-2 rounded-xl border text-center flex flex-col items-center justify-center gap-1 hover:scale-[1.02] active:scale-95 transition-transform cursor-pointer min-h-[92px] ${toneStyle.card}`}
                >
                  <div className="relative leading-none">
                    <span className="text-[28px]" aria-hidden="true">
                      {sticker.emoji}
                    </span>
                    <span
                      className="text-[12px] absolute -top-1 -right-2.5"
                      aria-hidden="true"
                    >
                      {sticker.accentEmoji}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-bold leading-tight line-clamp-2 ${toneStyle.label}`}
                  >
                    {sticker.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Zalo-style Bottom Tab Bar */}
      <div className="grid grid-cols-2 border-t border-[#EFECE4] bg-[#FAF8F4] shrink-0">
        <button
          type="button"
          data-testid="picker-tab-emoji"
          onClick={() => setActiveTab('emoji')}
          className={`h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'emoji'
              ? 'bg-white text-emerald-950 border-t-2 border-emerald-800'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Smile className="w-4 h-4" aria-hidden="true" />
          <span>Biểu tượng</span>
        </button>
        <button
          type="button"
          data-testid="picker-tab-sticker"
          onClick={() => setActiveTab('sticker')}
          className={`h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'sticker'
              ? 'bg-white text-emerald-950 border-t-2 border-emerald-800'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Sticker className="w-4 h-4" aria-hidden="true" />
          <span>Sticker Dòng họ</span>
        </button>
      </div>
    </div>
  );
};

interface ChatRichMessageBubbleProps {
  text: string;
  isOwn: boolean;
  compact?: boolean;
  isPinned?: boolean;
  pinnedHeader?: React.ReactNode;
}

/**
 * Renders chat message content cleanly:
 * - Single whitelisted `[STICKER:<id>]` -> vibrant heritage sticker card
 * - 1-3 emoji-only message -> enlarged expressive emoji bubble
 * - Standard text / mixed emoji message -> crisp archival chat bubble
 */
export const ChatRichMessageBubble: React.FC<ChatRichMessageBubbleProps> = ({
  text,
  isOwn,
  compact = false,
  isPinned = false,
  pinnedHeader,
}) => {
  const sticker = parseSingleStickerToken(text);
  if (sticker) {
    const toneStyle = STICKER_TONE_STYLES[sticker.tone];
    return (
      <div
        data-testid={`rendered-sticker-${sticker.id}`}
        className={`rounded-2xl border px-4 py-3 text-center min-w-[152px] max-w-[220px] shadow-xs ${toneStyle.card} ${
          isPinned ? 'ring-1 ring-amber-400/80' : ''
        }`}
      >
        {pinnedHeader}
        <div className="relative inline-block leading-none my-0.5">
          <span className="text-[44px]" aria-hidden="true">
            {sticker.emoji}
          </span>
          <span className="text-[18px] absolute -top-1 -right-3" aria-hidden="true">
            {sticker.accentEmoji}
          </span>
        </div>
        <p className={`text-sm font-bold leading-snug mt-1 ${toneStyle.label}`}>
          {sticker.label}
        </p>
        <p className={`text-[11px] font-medium mt-0.5 ${toneStyle.sub}`}>
          {sticker.sublabel}
        </p>
      </div>
    );
  }

  const emojiOnly = isEmojiOnlyMessage(text);
  if (emojiOnly && !isPinned) {
    return (
      <div
        data-testid="rendered-emoji-only"
        className={`px-2 py-1 text-[34px] sm:text-[38px] leading-none tracking-wide select-text ${
          isOwn ? 'text-right' : 'text-left'
        }`}
      >
        {text.trim()}
      </div>
    );
  }

  return (
    <div
      className={`${
        compact
          ? 'px-3 py-1.5 text-[13px] leading-snug'
          : 'px-3.5 py-2.5 text-[14px] leading-relaxed'
      } whitespace-pre-line break-words ${
        isOwn
          ? 'bg-[#065039] text-white rounded-2xl rounded-br-sm shadow-2xs'
          : 'bg-white text-stone-800 border border-[#E7E2D8] rounded-2xl rounded-bl-sm shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
      } ${isPinned ? 'ring-1 ring-amber-400/70' : ''}`}
    >
      {pinnedHeader}
      {text}
    </div>
  );
};
