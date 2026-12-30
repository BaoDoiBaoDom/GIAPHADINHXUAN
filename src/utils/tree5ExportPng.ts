import type { Member } from '../types/genealogy';
import type { TreeV2Theme } from './treeV2';

export interface ExportTree5PngOptions {
  svgEl: SVGSVGElement;
  bounds: { minX: number; minY: number; width: number; height: number };
  focusMember: Member;
  focusDoi?: number | null;
  theme: TreeV2Theme;
}

function slugifyName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 48);
}

/**
 * Fetches an image URL as a data URI (CORS-safe, short timeout).
 * Returns null if the remote host blocks CORS so the exporter falls back cleanly
 * instead of tainting the HTML5 Canvas.
 */
async function tryFetchAsDataUrl(url: string, timeoutMs = 2600): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { mode: 'cors', signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Exports the rendered Cây 5 đời SVG into a crisp, high-DPI PNG image
 * framed with an archival family header and subtle legend — ready to save
 * or share directly on Zalo family groups.
 */
export async function exportTree5ToPng({
  svgEl,
  bounds,
  focusMember,
  focusDoi,
  theme,
}: ExportTree5PngOptions): Promise<{ ok: boolean; fileName: string }> {
  const isGold = theme === 'classic-gold';
  const slug = slugifyName(focusMember.fullName) || 'gia-dinh';
  const fileName = `cay-5-doi-${slug}.png`;

  const svgClone = svgEl.cloneNode(true) as SVGSVGElement;
  svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svgClone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  svgClone.setAttribute(
    'viewBox',
    `${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`
  );
  svgClone.setAttribute('width', String(Math.ceil(bounds.width)));
  svgClone.setAttribute('height', String(Math.ceil(bounds.height)));

  // Inline external avatar images as data URLs; strip un-inlinable CORS images safely
  const imageEls = Array.from(svgClone.querySelectorAll('image'));
  await Promise.all(
    imageEls.map(async (img) => {
      const href = img.getAttribute('href') || img.getAttribute('xlink:href') || '';
      const dataUrl = await tryFetchAsDataUrl(href);
      if (dataUrl) {
        img.setAttribute('href', dataUrl);
        img.removeAttribute('xlink:href');
      } else {
        // Safely remove untrusted cross-origin image so canvas export never fails
        img.parentNode?.removeChild(img);
      }
    })
  );

  // Cleanly render SVG into an offscreen high-DPI canvas with ceremonial frame
  const headerH = 104;
  const footerH = 44;
  const padX = 36;
  const padY = 18;
  const contentW = Math.max(680, Math.ceil(bounds.width));
  const contentH = Math.max(360, Math.ceil(bounds.height));
  const logicalW = contentW + padX * 2;
  const logicalH = headerH + contentH + padY * 2 + footerH;

  // Pick crisp 2x–2.5x retina scale while capping max dimension at 3400px for mobile safety
  const maxDim = Math.max(logicalW, logicalH);
  const scale = Math.min(2.4, Math.max(1.25, 3400 / maxDim));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * scale);
  canvas.height = Math.round(logicalH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ok: false, fileName };

  ctx.scale(scale, scale);

  // 1. Background & Subtle Archival Double Border
  const bg = isGold ? '#110E0B' : '#FBF9F5';
  const borderOuter = isGold ? '#8B6B35' : '#D5C7AE';
  const borderInner = isGold ? '#42331E' : '#EAE2D3';
  const titleColor = isGold ? '#F7E7C6' : '#064E3B';
  const kickerColor = isGold ? '#D7AD58' : '#9A6B2F';
  const mutedColor = isGold ? '#AE9A7C' : '#6B655D';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, logicalW, logicalH);

  ctx.strokeStyle = borderOuter;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(12, 12, logicalW - 24, logicalH - 24);
  ctx.strokeStyle = borderInner;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(17, 17, logicalW - 34, logicalH - 34);

  // 2. Ceremonial Header Banner
  ctx.textAlign = 'center';
  ctx.fillStyle = kickerColor;
  ctx.font = '700 12px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillText('ĐINH XUÂN TỘC PHẢ  ·  SƠ ĐỒ 5 ĐỜI NỘI – NGOẠI', logicalW / 2, 46);

  ctx.fillStyle = titleColor;
  ctx.font = '700 26px Georgia, "Times New Roman", ui-serif, serif';
  const mainTitle = focusDoi
    ? `${focusMember.fullName} · Đời ${focusDoi}`
    : focusMember.fullName;
  ctx.fillText(mainTitle, logicalW / 2, 78);

  // Decorative divider under header
  ctx.strokeStyle = borderOuter;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(logicalW / 2 - 120, 94);
  ctx.lineTo(logicalW / 2 + 120, 94);
  ctx.stroke();

  // 3. Draw serialized SVG tree centered inside body
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(svgClone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = (err) => reject(err);
      el.src = blobUrl;
    });
    const drawX = Math.round((logicalW - bounds.width) / 2);
    const drawY = headerH + padY;
    ctx.drawImage(img, drawX, drawY, bounds.width, bounds.height);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }

  // 4. Archival Footer & Color Legend
  const footerY = logicalH - 25;
  const dateLabel = new Date().toLocaleDateString('vi-VN');
  ctx.fillStyle = mutedColor;
  ctx.font = '600 11px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('— Bên nội   ·   — Bên ngoại   ·   ♥ Vợ chồng', 28, footerY);

  ctx.textAlign = 'right';
  ctx.fillText(`Xuất ngày ${dateLabel} · Đinh Xuân Tộc Phả`, logicalW - 28, footerY);

  // 5. Trigger PNG Download
  const pngBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 0.96)
  );
  if (!pngBlob) return { ok: false, fileName };

  const downloadUrl = URL.createObjectURL(pngBlob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);

  return { ok: true, fileName };
}
