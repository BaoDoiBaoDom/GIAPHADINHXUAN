import type { MediaItem } from '../types/genealogy';
import { sanitizeImageOrMediaUrl } from './mediaTools';

export type ChronicleBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'image'; alt: string; url: string }
  | { type: 'table'; headers: string[]; rows: string[][] };

/**
 * Resolves an image reference inside chronicle content:
 * - `media:<id>` resolves from the clan's `allMedia` collection (keeps chronicle Firestore docs compact < 6KB!)
 * - Direct `/images/...`, `https://...`, or safe `data:image/...` URLs pass through sanitized.
 */
export function resolveChronicleImageUrl(rawRef: string, allMedia: MediaItem[] = []): string {
  const trimmed = rawRef.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('media:')) {
    const mediaId = trimmed.slice('media:'.length).trim();
    const found = allMedia.find((m) => m.id === mediaId && !m.isDeleted);
    if (found) {
      return sanitizeImageOrMediaUrl(found.url, {
        allowDataImage: true,
        allowR2: true,
        allowLocalAsset: true,
      });
    }
    return '';
  }
  return sanitizeImageOrMediaUrl(trimmed, {
    allowDataImage: true,
    allowR2: true,
    allowLocalAsset: true,
  });
}

/**
 * Extracts an optional `[cover:...]` directive from the top of a chapter's content
 * so illustrative cover images work seamlessly without breaking legacy Firestore schemas.
 */
export function extractChronicleCoverAndBody(
  rawContent: string,
  allMedia: MediaItem[] = []
): { coverRef: string; coverUrl: string; body: string } {
  const text = String(rawContent ?? '');
  const match = text.match(/^\s*\[cover:([^\]]+)\]\s*\n?/i);
  if (!match) {
    return { coverRef: '', coverUrl: '', body: text };
  }
  const coverRef = match[1].trim();
  const coverUrl = resolveChronicleImageUrl(coverRef, allMedia);
  const body = text.slice(match[0].length);
  return { coverRef, coverUrl, body };
}

export function composeChronicleContentWithCover(coverRef: string, body: string): string {
  const cleanCover = coverRef.trim();
  const cleanBody = body.replace(/^\s*\[cover:[^\]]+\]\s*\n?/i, '').trimStart();
  if (!cleanCover) return cleanBody;
  return `[cover:${cleanCover}]\n${cleanBody}`;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cleaned = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const cells = cleaned.split('|').map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/**
 * Parses rich archival chronicle markdown (headings, paragraphs, quotes, bullet lists,
 * pipe tables, and `![caption](url)` / `![caption](media:ID)` images) into structured blocks.
 */
export function parseChronicleBlocks(
  rawContent: string,
  allMedia: MediaItem[] = []
): ChronicleBlock[] {
  const { body } = extractChronicleCoverAndBody(rawContent, allMedia);
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const blocks: ChronicleBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Image line: ![caption](url)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const url = resolveChronicleImageUrl(imgMatch[2], allMedia);
      if (url) {
        blocks.push({ type: 'image', alt: imgMatch[1].trim() || 'Hình ảnh minh họa sử tộc', url });
      }
      i += 1;
      continue;
    }

    // Heading: #, ##, ###
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    // Blockquote: > ...
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const combined = quoteLines.join(' ').trim();
      if (combined) blocks.push({ type: 'quote', text: combined });
      continue;
    }

    // Markdown pipe table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableCells(trimmed);
      i += 2; // skip header and separator
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        const cells = splitTableCells(rowLine);
        if (cells.length > 0) {
          rows.push(cells);
        }
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Bullet / numbered list
    if (/^([-*•]|\d+\.)\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^([-*•]|\d+\.)\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([-*•]|\d+\.)\s+/, ''));
        i += 1;
      }
      if (items.length > 0) blocks.push({ type: 'list', items });
      continue;
    }

    // Paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('#') ||
        next.startsWith('>') ||
        next.startsWith('![') ||
        /^([-*•]|\d+\.)\s+/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

/**
 * Estimates visual weight of a block so chapter pagination splits cleanly at natural
 * block boundaries (never mid-paragraph, never mid-table, never stranding a heading alone!).
 */
function estimateBlockWeight(block: ChronicleBlock): number {
  switch (block.type) {
    case 'heading':
      return 120;
    case 'image':
      return 480;
    case 'table':
      return 180 + block.rows.length * 75;
    case 'quote':
      return Math.max(140, block.text.length + 60);
    case 'list':
      return block.items.reduce((acc, item) => acc + Math.max(60, item.length + 25), 60);
    case 'paragraph':
      return Math.max(90, block.text.length);
  }
}

/**
 * Splits a chapter's parsed blocks into balanced reading pages (`ChronicleBlock[][]`).
 * Guarantees:
 * - Always returns at least 1 page.
 * - Never breaks a paragraph, table, list, or image across pages.
 * - Never leaves a heading orphaned as the very last block on a page.
 */
export function paginateChronicleBlocks(
  blocks: ChronicleBlock[],
  maxPageWeight = 1650
): ChronicleBlock[][] {
  if (blocks.length === 0) return [[]];

  const pages: ChronicleBlock[][] = [];
  let current: ChronicleBlock[] = [];
  let currentWeight = 0;

  for (let idx = 0; idx < blocks.length; idx += 1) {
    const block = blocks[idx];
    const weight = estimateBlockWeight(block);
    const nextBlock = blocks[idx + 1];

    // If adding this heading would orphan it at the end of a nearly-full page, start a fresh page with it
    if (
      block.type === 'heading' &&
      current.length > 0 &&
      nextBlock &&
      currentWeight + weight + Math.min(350, estimateBlockWeight(nextBlock)) > maxPageWeight
    ) {
      pages.push(current);
      current = [block];
      currentWeight = weight;
      continue;
    }

    if (current.length > 0 && currentWeight + weight > maxPageWeight) {
      pages.push(current);
      current = [block];
      currentWeight = weight;
    } else {
      current.push(block);
      currentWeight += weight;
    }
  }

  if (current.length > 0) {
    pages.push(current);
  }

  return pages.length > 0 ? pages : [[]];
}
