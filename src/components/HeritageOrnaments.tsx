import React from 'react';

/**
 * Lightweight, strictly static traditional Vietnamese SVG watermarks & dividers
 * for the Sử tộc & Tộc ước (Clan Chronicle) reading experience.
 * Zero neon colors, zero pulsing/flashing animations.
 */

export const DongSonDrumWatermark: React.FC<{ className?: string }> = ({ className = '' }) => {
  const rays = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);
  const ticks = Array.from({ length: 36 }, (_, i) => (i * 360) / 36);
  const birds = Array.from({ length: 8 }, (_, i) => (i * 360) / 8);

  return (
    <svg
      viewBox="0 0 400 400"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      {/* Outer bronze drum concentric bands */}
      <circle cx="200" cy="200" r="192" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="200" cy="200" r="184" stroke="currentColor" strokeWidth="1" strokeDasharray="3 5" />
      <circle cx="200" cy="200" r="160" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="200" cy="200" r="134" stroke="currentColor" strokeWidth="1" />
      <circle cx="200" cy="200" r="102" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="200" cy="200" r="88" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 4" />
      <circle cx="200" cy="200" r="52" stroke="currentColor" strokeWidth="1.2" />

      {/* Geometric tooth / comb band */}
      {ticks.map((deg) => (
        <line
          key={deg}
          x1="200"
          y1="18"
          x2="200"
          y2="28"
          stroke="currentColor"
          strokeWidth="1.1"
          transform={`rotate(${deg} 200 200)`}
        />
      ))}

      {/* Stylized Chim Lạc (mythical Đông Sơn birds) circling the outer ring */}
      {birds.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 200 200)`}>
          <path
            d="M186 52 C196 46, 210 47, 222 54 C213 55, 206 58, 201 63 C199 58, 193 55, 186 52 Z"
            stroke="currentColor"
            strokeWidth="1.1"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <path
            d="M196 52 C198 44, 206 42, 212 45"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>
      ))}

      {/* 14-ray Đông Sơn central sun star */}
      {rays.map((deg) => (
        <polygon
          key={deg}
          points="200,118 194,162 206,162"
          fill="currentColor"
          fillOpacity="0.24"
          stroke="currentColor"
          strokeWidth="0.8"
          transform={`rotate(${deg} 200 200)`}
        />
      ))}
      <circle cx="200" cy="200" r="34" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="200" cy="200" r="14" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
};

export const AntiqueLotusDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`flex items-center justify-center gap-3 text-[#9A6F26] select-none ${className}`}
  >
    <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#C9B38C] to-[#9A6F26]/70" />
    <svg viewBox="0 0 84 26" className="w-16 h-5 shrink-0" fill="none">
      {/* Central lotus petal */}
      <path
        d="M42 3 C46 9, 46 17, 42 22 C38 17, 38 9, 42 3 Z"
        stroke="currentColor"
        strokeWidth="1.2"
        fill="currentColor"
        fillOpacity="0.14"
      />
      {/* Inner left & right petals */}
      <path
        d="M42 21 C34 19, 31 12, 34 6 C38 10, 40 15, 42 21 Z"
        stroke="currentColor"
        strokeWidth="1.1"
        fill="currentColor"
        fillOpacity="0.08"
      />
      <path
        d="M42 21 C50 19, 53 12, 50 6 C46 10, 44 15, 42 21 Z"
        stroke="currentColor"
        strokeWidth="1.1"
        fill="currentColor"
        fillOpacity="0.08"
      />
      {/* Outer petals & scroll tendrils */}
      <path
        d="M39 21 C29 22, 23 17, 22 12 C28 13, 33 16, 39 21 Z"
        stroke="currentColor"
        strokeWidth="1"
      />
      <path
        d="M45 21 C55 22, 61 17, 62 12 C56 13, 51 16, 45 21 Z"
        stroke="currentColor"
        strokeWidth="1"
      />
      <path d="M18 18 C13 18, 9 16, 6 13" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <path d="M66 18 C71 18, 75 16, 78 13" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <circle cx="42" cy="14" r="1.4" fill="#8C1D18" />
    </svg>
    <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#C9B38C] to-[#9A6F26]/70" />
  </div>
);

export const CraneCornerMotif: React.FC<{ className?: string; flip?: boolean }> = ({
  className = '',
  flip = false,
}) => (
  <svg
    viewBox="0 0 120 64"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${flip ? '-scale-x-100' : ''} ${className}`}
  >
    {/* Stylized antique Chim Hạc gliding over clouds */}
    <path
      d="M12 46 C26 42, 42 36, 56 32 C68 29, 80 30, 92 26 C99 24, 105 18, 110 15"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <path
      d="M48 34 C42 22, 34 14, 24 12 C34 18, 40 25, 43 35"
      stroke="currentColor"
      strokeWidth="1.15"
      fill="currentColor"
      fillOpacity="0.12"
    />
    <path
      d="M56 32 C54 18, 48 10, 38 6 C48 12, 56 18, 63 30"
      stroke="currentColor"
      strokeWidth="1.1"
      fill="currentColor"
      fillOpacity="0.08"
    />
    <path
      d="M84 28 C89 22, 96 17, 104 16 C100 20, 96 24, 90 28"
      stroke="currentColor"
      strokeWidth="1"
    />
    {/* Subtle traditional cloud curl below */}
    <path
      d="M14 54 C24 49, 34 56, 46 53 C56 50, 66 56, 78 52 C88 49, 98 54, 108 51"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      strokeOpacity="0.7"
    />
  </svg>
);

export const VermilionSealMark: React.FC<{ label?: string; className?: string }> = ({
  label = 'ĐINH XUÂN',
  className = '',
}) => (
  <span
    aria-hidden="true"
    className={`inline-flex items-center justify-center px-2 py-0.5 border border-[#8C1D18]/75 text-[#8C1D18] bg-[#8C1D18]/[0.05] font-serif text-[10px] font-bold tracking-[0.16em] uppercase rounded-[3px] select-none ${className}`}
  >
    {label}
  </span>
);
