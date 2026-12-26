import React, { useId } from 'react';
export {
  ChroniclePageBorder,
  ChronicleThemedDivider,
  type ChroniclePageBorderProps,
} from './chronicle/ChronicleBorders';
export {
  ChronicleWatermark,
  type ChronicleWatermarkProps,
} from './chronicle/ChronicleWatermarks';

/**
 * Procedural Archival Paper Texture (Giấy Dó / Fine Fiber Overlay).
 * 100% Inline SVG using feTurbulence — zero external assets, print-safe.
 */
export const ChroniclePaperTexture: React.FC<{
  enabled: boolean;
  className?: string;
}> = ({ enabled, className = '' }) => {
  const filterId = useId().replace(/:/g, '');
  if (!enabled) return null;

  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 w-full h-full opacity-[0.16] mix-blend-multiply ${className}`}
    >
      <defs>
        <filter id={`paper-grain-${filterId}`} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.68"
            numOctaves={4}
            stitchTiles="stitch"
          />
          <feColorMatrix
            type="matrix"
            values="0.34 0.34 0.34 0 0
                    0.30 0.30 0.30 0 0
                    0.24 0.24 0.24 0 0
                    0    0    0    0.34 0"
          />
        </filter>
      </defs>
      <rect width="100%" height="100%" filter={`url(#paper-grain-${filterId})`} />
    </svg>
  );
};
