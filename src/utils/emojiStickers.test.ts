import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLAN_STICKERS,
  EMOJI_CATEGORIES,
  encodeStickerToken,
  formatMessagePreview,
  isEmojiOnlyMessage,
  parseSingleStickerToken,
} from './emojiStickers';

test('Emoji & Sticker Catalog: ships 4 emoji categories and 16 whitelisted Vietnamese heritage stickers with safe token round-trip', () => {
  assert.equal(EMOJI_CATEGORIES.length, 4);
  assert.equal(CLAN_STICKERS.length, 16);

  for (const sticker of CLAN_STICKERS) {
    const token = encodeStickerToken(sticker.id);
    assert.equal(token, `[STICKER:${sticker.id}]`);
    const parsed = parseSingleStickerToken(`  ${token}  `);
    assert.ok(parsed);
    assert.equal(parsed.id, sticker.id);
    assert.equal(formatMessagePreview(token), `${sticker.emoji} ${sticker.label}`);
  }

  // Rejects forged sticker IDs, XSS payloads, and mixed content
  assert.equal(parseSingleStickerToken('[STICKER:unknown-fake]'), null);
  assert.equal(parseSingleStickerToken('[STICKER:<img src=x onerror=alert(1)>]'), null);
  assert.equal(parseSingleStickerToken('Xin chào [STICKER:kinh-chao]'), null);
  assert.throws(() => encodeStickerToken('not-in-whitelist'));
  assert.equal(
    formatMessagePreview('Lời chúc: [STICKER:an-khang]'),
    'Lời chúc: 🧧 An khang thịnh vượng'
  );
});

test('Emoji-only Message Detector: enlarges 1-3 pure emojis while rejecting normal text or 4+ emojis', () => {
  assert.equal(isEmojiOnlyMessage('🙏'), true);
  assert.equal(isEmojiOnlyMessage('😛😭'), true);
  assert.equal(isEmojiOnlyMessage('❤️ 🪷 🎉'), true);
  assert.equal(isEmojiOnlyMessage('🙏 '), true);

  assert.equal(isEmojiOnlyMessage('😀😃😄😁'), false);
  assert.equal(isEmojiOnlyMessage('Chào bà con 🙏'), false);
  assert.equal(isEmojiOnlyMessage('123'), false);
  assert.equal(isEmojiOnlyMessage(''), false);
  assert.equal(isEmojiOnlyMessage('[STICKER:kinh-chao]'), false);
});
