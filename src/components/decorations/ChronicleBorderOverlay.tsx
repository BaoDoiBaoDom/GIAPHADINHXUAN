import React, { useEffect, useId, useState } from 'react';
import { BorderOverlayProps, BorderStyleId } from './decorationTypes';

/**
 * Museum-Grade Vietnamese Heritage Page Borders (100% Inline SVG · Line art 0.5pt–1.5pt).
 * Faithfully drafted after authentic Vietnamese archival & imperial woodblock prototypes:
 *  01. Viền đơn mảnh       ('thin-single')        — Crop marks + delicate botanical corner filigree
 *  02. Mộc bản góc khuyết  ('woodblock-notched')  — Stepped notched woodblock rails, 8-petal Hoa Thị & hanging Ngọc Khánh tassel
 *  03. Triện hồi văn       ('meander-seal')       — Full 4-side repeating Chữ Vạn meander band & Ngọc Khánh clasps
 *  04. Rồng Phượng & Châu  ('dragon-phoenix')     — Top Lưỡng Long chầu Minh Châu, Bottom Phượng Hoàng & Sóng Thủy Ba
 *  05. Đài Sen Tứ Quý      ('lotus-four-seasons') — Sculpted lotus blooms, veined leaves, buds, Four-Seasons vines & Thủy Ba base
 *  06. Thủy mặc Trúc Mai   ('ink-bamboo-plum')    — Asymmetric literati segmented bamboo culms & 5-petal Hoa Mai plum branches
 *
 * Uses `currentColor` exclusively so any theme palette (Đỏ son, Vàng kim, Đồng sậm, Nâu gỗ, Mực tàu)
 * applies instantaneously on screen and in A4 print (`printColorAdjust: 'exact'`).
 */

/* ========================================================================== */
/* 01. VIỀN ĐƠN MẢNH (CROP MARKS + DELICATE BOTANICAL CORNER FILIGREE)        */
/* ========================================================================== */

const ThinSingleCornerSvg: React.FC = () => (
  <svg viewBox="0 0 120 120" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Printer's corner crop marks (Dấu kê in cổ điển) */}
      <path d="M2 15 H15 V2" strokeWidth="0.9" opacity="0.72" />
      <path d="M5 10 H10 V5" strokeWidth="0.65" opacity="0.5" />
      {/* Primary fine outer rail & inner whisper hairline */}
      <path d="M12 120 V12 H120" strokeWidth="1.25" />
      <path d="M17 120 V17 H120" strokeWidth="0.6" opacity="0.58" />

      {/* Delicate classical corner acanthus / heritage leaf filigree */}
      <path
        d="M17 17 C28 17, 36 22, 34 34 C22 36, 17 28, 17 17 Z"
        strokeWidth="0.95"
        fill="currentColor"
        fillOpacity="0.1"
      />
      {/* Upper curling vine tendril hugging top rail */}
      <path
        d="M32 24 C42 17, 54 18, 62 24 C67 28, 63 34, 57 32 C52 30, 53 24, 58 24"
        strokeWidth="0.9"
      />
      <path
        d="M62 22 C72 17, 84 18, 92 22 C84 26, 74 26, 65 24"
        strokeWidth="0.8"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M92 21 C99 18, 106 19, 112 22"
        strokeWidth="0.7"
        opacity="0.75"
      />
      {/* Left curling vine tendril hugging left rail */}
      <path
        d="M24 32 C17 42, 18 54, 24 62 C28 67, 34 63, 32 57 C30 52, 24 53, 24 58"
        strokeWidth="0.9"
      />
      <path
        d="M22 62 C17 72, 18 84, 22 92 C26 84, 26 74, 24 65"
        strokeWidth="0.8"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M21 92 C18 99, 19 106, 22 112"
        strokeWidth="0.7"
        opacity="0.75"
      />
      {/* Diagonal inward blossom flourish */}
      <path
        d="M33 33 C42 35, 48 41, 46 47 C40 48, 35 42, 33 33 Z"
        strokeWidth="0.85"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path d="M46 46 C51 48, 55 52, 56 56" strokeWidth="0.7" opacity="0.7" />
      <circle cx="24" cy="24" r="1.9" fill="currentColor" fillOpacity="0.7" />
      <circle cx="48" cy="20" r="1.1" fill="currentColor" fillOpacity="0.65" />
      <circle cx="20" cy="48" r="1.1" fill="currentColor" fillOpacity="0.65" />
    </g>
  </svg>
);

/* ========================================================================== */
/* 02. MỘC BẢN GÓC KHUYẾT (STEPPED WOODBLOCK + HOA THỊ + NGỌC KHÁNH TASSEL)   */
/* ========================================================================== */

const WoodblockNotchedCornerSvg: React.FC = () => (
  <svg viewBox="0 0 132 132" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="square" strokeLinejoin="miter">
      {/* Stepped indented outer woodblock frame rail (stops cleanly at y=132, x=132 to meet straight rails) */}
      <path
        d="M8 132 V36 H22 V22 H36 V8 H132"
        strokeWidth="2.1"
      />
      {/* Inner companion double woodblock rail */}
      <path
        d="M14 132 V42 H28 V28 H42 V14 H132"
        strokeWidth="1.05"
        opacity="0.88"
      />
      {/* Delicate third inner carved-wood accent groove */}
      <path
        d="M20 120 V48 H34 V34 H48 V20 H120"
        strokeWidth="0.6"
        opacity="0.52"
      />

      {/* Recessed outer corner square housing the 8-petal Hoa Thị rosette */}
      <rect
        x="4"
        y="4"
        width="24"
        height="24"
        strokeWidth="1.15"
        fill="currentColor"
        fillOpacity="0.06"
      />
      <rect
        x="7"
        y="7"
        width="18"
        height="18"
        strokeWidth="0.55"
        opacity="0.55"
      />
      {/* Crisp 8-Petal Hoa Thị Rosette (Hoa thị 8 cánh cổ điển) */}
      <g transform="translate(16 16)">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <path
            key={deg}
            d="M0 -1.8 C2.1 -4.2, 2.2 -7.4, 0 -9.2 C-2.2 -7.4, -2.1 -4.2, 0 -1.8 Z"
            strokeWidth="0.7"
            fill="currentColor"
            fillOpacity={deg % 90 === 0 ? 0.34 : 0.18}
            transform={`rotate(${deg})`}
          />
        ))}
        <circle cx="0" cy="0" r="2.2" fill="currentColor" fillOpacity="0.75" />
      </g>

      {/* Ornate Interlocking Pan Chang / Ngọc Khánh Knot & Silk Tassel hanging at inner notch */}
      <g transform="translate(50 50)" strokeLinecap="round" strokeLinejoin="round">
        {/* Suspension cord anchored to inner notch */}
        <path d="M-16 -16 L-9 -9" strokeWidth="0.9" />
        {/* Interlocking Endless Knot (Cát Tường kết / Ngọc Khánh thắt nút) */}
        <rect
          x="-11"
          y="-11"
          width="22"
          height="22"
          transform="rotate(45)"
          strokeWidth="1.05"
          fill="currentColor"
          fillOpacity="0.1"
        />
        <rect
          x="-6.5"
          y="-6.5"
          width="13"
          height="13"
          transform="rotate(45)"
          strokeWidth="0.8"
        />
        <path d="M-15 0 H-7 M7 0 H15 M0 -15 V-7 M0 7 V15" strokeWidth="0.9" />
        <circle cx="0" cy="0" r="2" fill="currentColor" fillOpacity="0.55" />
        {/* Jade bead & flowing silk tassel (Tua rua mềm mại) */}
        <circle cx="0" cy="18.5" r="2.6" strokeWidth="0.9" fill="currentColor" fillOpacity="0.28" />
        <path
          d="M-2.2 21 C-4.2 28, -5.2 35, -6 43 M-0.8 21.5 C-1.8 29, -2.2 36, -2.5 45 M0.8 21.5 C1.8 29, 2.2 36, 2.5 45 M2.2 21 C4.2 28, 5.2 35, 6 43 M0 21.5 V46"
          strokeWidth="0.75"
          opacity="0.82"
        />
        <path d="M-3.4 24.5 H3.4" strokeWidth="0.95" />
      </g>

      {/* Subtle carved woodblock bead markers along rails */}
      <circle cx="72" cy="14" r="1.4" fill="currentColor" fillOpacity="0.6" />
      <circle cx="96" cy="14" r="1.1" fill="currentColor" fillOpacity="0.45" />
      <circle cx="14" cy="72" r="1.4" fill="currentColor" fillOpacity="0.6" />
      <circle cx="14" cy="96" r="1.1" fill="currentColor" fillOpacity="0.45" />
    </g>
  </svg>
);

/* ========================================================================== */
/* 03. TRIỆN HỒI VĂN (INTERLOCKING CHỮ VẠN CORNERS + CONTINUOUS 4-SIDE BAND)  */
/* ========================================================================== */

const MeanderSealCornerSvg: React.FC = () => (
  <svg viewBox="0 0 112 112" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="square" strokeLinejoin="miter">
      {/* Crisp double outer perimeter frame */}
      <path d="M4 112 V4 H112" strokeWidth="1.9" />
      <path d="M8.5 112 V8.5 H112" strokeWidth="0.85" opacity="0.8" />
      {/* Inner bounding line of the 20px meander fret band (from 8.5 to 28.5) */}
      <path d="M28.5 112 V28.5 H112" strokeWidth="1.15" />
      <path d="M33 112 V33 H112" strokeWidth="0.65" opacity="0.65" />

      {/* Authentic interlocking Chữ Vạn (Swastika/Key) corner square [11..26] */}
      <rect x="11.5" y="11.5" width="14" height="14" strokeWidth="1.1" fill="currentColor" fillOpacity="0.08" />
      <path d="M18.5 11.5 V25.5 M11.5 18.5 H25.5" strokeWidth="0.95" />
      <path d="M18.5 14.5 H22.5 M22.5 18.5 V22.5 M18.5 22.5 H14.5 M14.5 18.5 V14.5" strokeWidth="0.95" />

      {/* Repeating crisp Hồi Văn units along top arm [30..110] (4 clean units of 20px) */}
      {[30, 50, 70, 90].map((x) => (
        <path
          key={`mh-${x}`}
          d={`M${x} 25.5 V11.5 H${x + 17} V22 H${x + 5.5} V15.5 H${x + 12.5} V19 H${x + 9}`}
          strokeWidth="1.05"
        />
      ))}
      {/* Repeating crisp Hồi Văn units along left arm [30..110] */}
      {[30, 50, 70, 90].map((y) => (
        <path
          key={`mv-${y}`}
          d={`M25.5 ${y} H11.5 V${y + 17} H22 V${y + 5.5} H15.5 V${y + 12.5} H19 V${y + 9}`}
          strokeWidth="1.05"
        />
      ))}

      {/* Inner corner Ngọc Khánh / Triện angle motif */}
      <path d="M39 58 V39 H58 M39 46 H46 V39" strokeWidth="0.95" opacity="0.85" />
      <path
        d="M46 46 L52 42 L58 46 L52 50 Z"
        strokeWidth="0.85"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <rect x="46" y="46" width="5" height="5" fill="currentColor" fillOpacity="0.24" strokeWidth="0.7" />
    </g>
  </svg>
);

/** Traditional Vietnamese Jade Chime Clasp (Ngọc Khánh) for Woodblock & Meander mid-edges */
const JadeChimeClaspSvg: React.FC = () => (
  <svg viewBox="0 0 144 28" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
      <path
        d="M6 14 L24 7 L44 10 L72 3 L100 10 L120 7 L138 14 L120 21 L100 18 L72 25 L44 18 L24 21 Z"
        strokeWidth="1.1"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M28 14 L48 11 L72 7 L96 11 L116 14 L96 17 L72 21 L48 17 Z"
        strokeWidth="0.8"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <rect
        x="67.5"
        y="9.5"
        width="9"
        height="9"
        transform="rotate(45 72 14)"
        strokeWidth="0.9"
        fill="currentColor"
        fillOpacity="0.32"
      />
      <circle cx="42" cy="14" r="1.6" fill="currentColor" fillOpacity="0.7" />
      <circle cx="102" cy="14" r="1.6" fill="currentColor" fillOpacity="0.7" />
    </g>
  </svg>
);

/* ========================================================================== */
/* 04. RỒNG PHƯỢNG & CHÂU (TOP DRAGON, BOTTOM PHOENIX, PEARL & ROYAL WAVES)   */
/* ========================================================================== */

/** Top-Left Imperial Dragon Corner (Rồng chầu Minh Châu — mirrored for Top-Right) */
const ImperialDragonCornerSvg: React.FC = () => (
  <svg viewBox="0 0 156 156" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Double imperial frame rails */}
      <path d="M5 156 V5 H156" strokeWidth="1.7" strokeLinecap="square" />
      <path d="M11 156 V11 H156" strokeWidth="0.8" opacity="0.7" strokeLinecap="square" />

      {/* === DRAGON HEAD facing RIGHT toward Top-Center Flaming Pearl === */}
      {/* Upturned snout, crest & arched brow */}
      <path
        d="M72 26 C80 19, 92 18, 101 21 C108 23, 117 19, 124 14 C122 22, 118 27, 110 30 C118 31, 125 29, 131 25 C128 32, 120 35, 110 35 H90"
        strokeWidth="1.15"
        fill="currentColor"
        fillOpacity="0.2"
      />
      {/* Open lower jaw with sharp fangs */}
      <path
        d="M90 38 C99 40, 110 41, 120 38 C124 37, 127 35, 129 33 C124 42, 113 46, 100 45 C92 44, 85 41, 79 37"
        strokeWidth="1.05"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path d="M117 34 L115 39 M111 35 L110 39 M113 41 L114 37" strokeWidth="0.9" />
      {/* Dragon fire breath */}
      <path
        d="M122 33 C129 32, 136 29, 143 30 C137 34, 131 35, 125 35"
        strokeWidth="0.8"
      />
      {/* Almond fierce eye & furrowed brow */}
      <path
        d="M90 27 C95 23.5, 102 23.5, 105 27 C102 29.5, 95 29.5, 90 27 Z"
        fill="currentColor"
        fillOpacity="0.34"
        strokeWidth="0.85"
      />
      <circle cx="98" cy="27" r="1.8" fill="currentColor" />
      <path d="M87 23 C93 19, 101 19, 107 23" strokeWidth="0.9" />
      {/* Branched deer-like imperial antlers (Sừng Rồng) */}
      <path
        d="M84 22 C76 14, 66 12, 55 15 M73 16 C69 11, 63 10, 58 12 M79 19 C75 13, 72 9, 67 8"
        strokeWidth="1.05"
      />
      {/* Long sweeping Dragon Whiskers (Râu Rồng) */}
      <path
        d="M119 28 C128 23, 139 20, 149 16 M114 42 C125 47, 137 47, 146 41"
        strokeWidth="0.85"
      />
      {/* Chin beard tufts */}
      <path d="M97 45 C99 52, 104 55, 110 56 M90 44 C91 49, 95 52, 99 53" strokeWidth="0.78" />
      {/* Fiery neck mane (Bờm lửa) */}
      <path
        d="M71 27 C62 20, 53 19, 44 24 C52 26, 58 29, 62 34 M60 35 C49 28, 38 29, 30 36 C39 37, 46 39, 52 44 M49 46 C38 42, 29 45, 23 53 C32 53, 40 55, 46 60"
        strokeWidth="0.88"
        fill="currentColor"
        fillOpacity="0.14"
      />

      {/* === SCALED SERPENTINE DRAGON BODY curving down the left rail === */}
      <path
        d="M77 37 C58 37, 44 46, 36 61 C25 78, 23 100, 32 122 C36 132, 30 144, 19 150 C25 139, 23 128, 18 113 C13 94, 15 72, 27 52 C37 35, 53 26, 72 26"
        strokeWidth="1.2"
        fill="currentColor"
        fillOpacity="0.16"
      />
      {/* Dorsal spine fins along outer curve */}
      <path
        d="M25 54 L17 52 M20 69 L12 68 M16 86 L9 87 M17 103 L11 106 M22 120 L15 124 M26 134 L19 139"
        strokeWidth="0.9"
      />
      {/* Fine engraved fish-scales (Vảy Rồng) */}
      <path
        d="M47 41 C50 45, 45 50, 41 49 M36 56 C40 60, 35 66, 31 64 M28 74 C31 78, 28 84, 24 83 M24 91 C28 96, 26 101, 22 100 M26 109 C31 113, 29 118, 25 118 M30 125 C34 129, 32 134, 28 134"
        strokeWidth="0.75"
        opacity="0.78"
      />
      {/* Belly ribs along inner curve */}
      <path
        d="M42 54 L48 56 M34 70 L40 72 M30 88 L36 89 M32 106 L38 105"
        strokeWidth="0.65"
        opacity="0.6"
      />
      {/* Grasping 4-Clawed Dragon Foreleg & Talon (Chân Rồng) */}
      <path
        d="M37 70 C48 67, 58 72, 63 81 M63 81 L72 76 M63 81 L73 83 M63 81 L69 90 M63 81 L60 90"
        strokeWidth="1.0"
      />
      {/* Elbow flame tuft */}
      <path d="M47 68 C45 62, 48 58, 52 57" strokeWidth="0.75" />

      {/* === SWIRLING AUSPICIOUS CLOUDS (Vân Khánh) === */}
      <path
        d="M16 23 C19 15, 29 15, 32 22 C38 17, 45 20, 45 26 C39 28, 32 28, 26 32 C19 31, 15 27, 16 23 Z"
        strokeWidth="0.82"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M48 94 C57 89, 66 94, 65 103 C63 108, 56 111, 51 106 C48 103, 50 98, 55 100"
        strokeWidth="0.82"
      />
      <path
        d="M36 134 C44 127, 54 129, 57 137 C50 140, 42 140, 36 134 Z"
        strokeWidth="0.78"
        fill="currentColor"
        fillOpacity="0.13"
      />
    </g>
  </svg>
);

/** Bottom-Left Imperial Phoenix Corner (Phượng Hoàng múa — mirrored for Bottom-Right) */
const ImperialPhoenixCornerSvg: React.FC = () => (
  <svg viewBox="0 0 156 156" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Double imperial bottom-left rails */}
      <path d="M5 0 V151 H156" strokeWidth="1.7" strokeLinecap="square" />
      <path d="M11 0 V145 H156" strokeWidth="0.8" opacity="0.7" strokeLinecap="square" />

      {/* === PHOENIX HEAD & GRACEFUL S-CURVED NECK === */}
      <path
        d="M56 115 C67 110, 80 110, 89 103 C95 97, 100 91, 108 91 C115 91, 120 94, 126 95 L135 96 L125 100 C120 102, 114 102, 108 102 C101 103, 96 110, 89 118 C80 126, 67 129, 52 127 Z"
        strokeWidth="1.08"
        fill="currentColor"
        fillOpacity="0.2"
      />
      <circle cx="114" cy="95" r="1.7" fill="currentColor" />
      {/* Sweeping 3-strand Imperial Phoenix Crown Crest (Mào Phượng) */}
      <path
        d="M107 91 C100 82, 89 79, 78 82 M104 91 C95 85, 86 85, 77 89 M111 91 C105 79, 95 73, 84 74"
        strokeWidth="0.88"
      />
      <circle cx="77" cy="82" r="1.7" fill="currentColor" />
      <circle cx="84" cy="74" r="1.7" fill="currentColor" />

      {/* === LAYERED SPREAD PHOENIX WING === */}
      <path
        d="M71 113 C67 91, 74 67, 91 48 C85 65, 82 80, 85 95 C93 78, 104 65, 117 56 C106 74, 99 89, 93 104"
        strokeWidth="1.02"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path
        d="M78 104 L88 56 M82 104 L98 65 M87 104 L110 63 M75 100 L78 69"
        strokeWidth="0.75"
        opacity="0.78"
      />

      {/* === 3 UNDULATING PEACOCK-EYE PHOENIX TAIL PLUMES (Đuôi Phượng) === */}
      <path d="M53 121 C35 113, 24 93, 22 67 C21 48, 26 30, 32 15" strokeWidth="1.02" />
      <path
        d="M32 15 C38 22, 38 30, 31 36 C25 30, 25 22, 32 15 Z"
        strokeWidth="0.85"
        fill="currentColor"
        fillOpacity="0.2"
      />
      <circle cx="32" cy="26" r="2.4" fill="currentColor" fillOpacity="0.65" />

      <path d="M50 125 C35 119, 30 104, 37 85 C43 67, 50 54, 50 37" strokeWidth="0.95" />
      <path
        d="M50 37 C55 43, 54 52, 48 56 C42 51, 43 42, 50 37 Z"
        strokeWidth="0.82"
        fill="currentColor"
        fillOpacity="0.18"
      />
      <circle cx="49" cy="47" r="2.1" fill="currentColor" fillOpacity="0.6" />

      <path d="M56 128 C74 139, 100 139, 139 130" strokeWidth="0.98" />
      <path
        d="M139 130 C133 136, 125 137, 119 131 C125 126, 133 126, 139 130 Z"
        strokeWidth="0.82"
        fill="currentColor"
        fillOpacity="0.2"
      />
      <circle cx="129" cy="130.5" r="2.1" fill="currentColor" fillOpacity="0.6" />

      {/* Feather barbs & anchor cloud */}
      <path
        d="M24 80 L16 74 M23 61 L16 54 M36 95 L28 91 M85 135 L91 141 M106 137 L113 141"
        strokeWidth="0.7"
        opacity="0.68"
      />
      <path
        d="M17 137 C19 128, 30 126, 36 132 C42 129, 49 133, 48 140 C39 143, 26 143, 17 137 Z"
        strokeWidth="0.8"
        fill="currentColor"
        fillOpacity="0.14"
      />
    </g>
  </svg>
);

/** Top-Center Flaming Pearl Clasp (Ngọc Minh Châu Bốc Lửa) */
const FlamingPearlClaspSvg: React.FC = () => (
  <svg viewBox="0 0 168 38" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Flanking Lý-style cloud wings */}
      <path
        d="M6 19 C22 19, 32 11, 48 13 C57 14, 62 10, 68 12 C62 17, 62 21, 68 26 C62 28, 57 24, 48 25 C32 27, 22 19, 6 19 Z"
        strokeWidth="0.92"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M162 19 C146 19, 136 11, 120 13 C111 14, 106 10, 100 12 C106 17, 106 21, 100 26 C106 28, 111 24, 120 25 C136 27, 146 19, 162 19 Z"
        strokeWidth="0.92"
        fill="currentColor"
        fillOpacity="0.14"
      />
      {/* Sacred rising flames encircling the pearl */}
      <path
        d="M84 2 C87 8, 92 9, 93 16 C97 14, 98 18, 95 24 C93 30, 89 34, 84 35 C79 34, 75 30, 73 24 C70 18, 71 14, 75 16 C76 9, 81 8, 84 2 Z"
        strokeWidth="0.98"
        fill="currentColor"
        fillOpacity="0.18"
      />
      <circle cx="84" cy="20" r="7.5" strokeWidth="1.05" fill="currentColor" fillOpacity="0.22" />
      <path
        d="M84 16 C87 16, 88 19, 86.2 21.5 C84.5 23.8, 81 22.5, 81 20 C81 18.2, 82.8 17.6, 84 18.6"
        strokeWidth="0.8"
      />
    </g>
  </svg>
);

/** Bottom-Center Royal Tidal Wave Band (Sóng Nước Thủy Ba Cung Đình) */
const RoyalThuyBaWaveSvg: React.FC = () => (
  <svg viewBox="0 0 216 32" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Overlapping scalloped traditional Thủy Ba wave fans */}
      {[36, 72, 108, 144, 180].map((cx) => (
        <g key={cx}>
          <path
            d={`M${cx - 22} 28 A22 18 0 0 1 ${cx + 22} 28`}
            strokeWidth="0.95"
            fill="currentColor"
            fillOpacity="0.09"
          />
          <path d={`M${cx - 16} 28 A16 13 0 0 1 ${cx + 16} 28`} strokeWidth="0.72" opacity="0.78" />
          <path d={`M${cx - 10} 28 A10 8 0 0 1 ${cx + 10} 28`} strokeWidth="0.65" opacity="0.65" />
        </g>
      ))}
      {/* Central rising sea-foam peak & flanking curling wave crests */}
      <path
        d="M108 5 C112 11, 117 15, 123 19 C116 18, 111 20, 108 24 C105 20, 100 18, 93 19 C99 15, 104 11, 108 5 Z"
        strokeWidth="0.95"
        fill="currentColor"
        fillOpacity="0.2"
      />
      <path d="M12 27 C24 22, 34 15, 48 18 C38 22, 28 24, 18 28" strokeWidth="0.85" />
      <path d="M204 27 C192 22, 182 15, 168 18 C178 22, 188 24, 198 28" strokeWidth="0.85" />
      <circle cx="108" cy="14" r="1.5" fill="currentColor" fillOpacity="0.7" />
    </g>
  </svg>
);

/* ========================================================================== */
/* 05. ĐÀI SEN TỨ QUÝ (LOTUS BLOOMS, VEINED LEAVES, BUDS & FOUR-SEASON VINES) */
/* ========================================================================== */

const LotusFourSeasonsCornerSvg: React.FC = () => (
  <svg viewBox="0 0 148 148" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Double frame rails */}
      <path d="M5 148 V5 H148" strokeWidth="1.5" />
      <path d="M11 148 V11 H148" strokeWidth="0.75" opacity="0.62" />

      {/* === SCULPTED BLOOMING LOTUS FLOWER angled diagonally into page === */}
      <g transform="translate(40 40) rotate(135)">
        {/* Outer spreading petals */}
        <path
          d="M0 11 C-16 6, -26 -5, -24 -16 C-15 -13, -7 -6, 0 5 Z"
          strokeWidth="0.9"
          fill="currentColor"
          fillOpacity="0.1"
        />
        <path
          d="M0 11 C16 6, 26 -5, 24 -16 C15 -13, 7 -6, 0 5 Z"
          strokeWidth="0.9"
          fill="currentColor"
          fillOpacity="0.1"
        />
        {/* Mid sculpted lotus petals */}
        <path
          d="M0 13 C-13 2, -18 -13, -11 -26 C-4 -19, -1 -8, 0 9 Z"
          strokeWidth="0.95"
          fill="currentColor"
          fillOpacity="0.16"
        />
        <path
          d="M0 13 C13 2, 18 -13, 11 -26 C4 -19, 1 -8, 0 9 Z"
          strokeWidth="0.95"
          fill="currentColor"
          fillOpacity="0.16"
        />
        {/* Central tall pointed heart petal */}
        <path
          d="M0 15 C-10 2, -10 -15, 0 -30 C10 -15, 10 2, 0 15 Z"
          strokeWidth="1.05"
          fill="currentColor"
          fillOpacity="0.24"
        />
        {/* Delicate petal veins */}
        <path d="M0 -26 V11 M-10 -21 L-2 7 M10 -21 L2 7" strokeWidth="0.55" opacity="0.65" />
        {/* Lotus receptacle & seed dots */}
        <ellipse cx="0" cy="12" rx="8" ry="4" fill="currentColor" fillOpacity="0.3" strokeWidth="0.82" />
        <circle cx="-3.2" cy="12" r="0.95" fill="currentColor" />
        <circle cx="0" cy="12" r="1.05" fill="currentColor" />
        <circle cx="3.2" cy="12" r="0.95" fill="currentColor" />
      </g>

      {/* === RUFFLED CIRCULAR LOTUS LEAVES WITH RADIATING VEINS === */}
      {/* Top Lotus Leaf */}
      <path
        d="M72 28 C70 18, 80 14, 89 16 C98 14, 107 20, 105 28 C102 36, 92 38, 85 36 C77 38, 73 34, 72 28 Z"
        strokeWidth="0.88"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <circle cx="88" cy="26" r="1.5" fill="currentColor" fillOpacity="0.65" />
      <path
        d="M88 26 L76 20 M88 26 L88 16 M88 26 L100 20 M88 26 L101 29 M88 26 L76 32 M88 26 L88 36"
        strokeWidth="0.55"
        opacity="0.65"
      />
      {/* Left Lotus Leaf */}
      <path
        d="M28 72 C18 70, 14 80, 16 89 C14 98, 20 107, 28 105 C36 102, 38 92, 36 85 C38 77, 34 73, 28 72 Z"
        strokeWidth="0.88"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <circle cx="26" cy="88" r="1.5" fill="currentColor" fillOpacity="0.65" />
      <path
        d="M26 88 L20 76 M26 88 L16 88 M26 88 L20 100 M26 88 L29 101 M26 88 L32 76 M26 88 L36 88"
        strokeWidth="0.55"
        opacity="0.65"
      />

      {/* === CURVING FOUR-SEASONS STEMS & POINTED LOTUS BUDS === */}
      <path d="M56 26 C67 23, 76 26, 85 26 M104 25 C112 24, 119 22, 125 21" strokeWidth="0.88" />
      <path
        d="M123 21 C129 16, 137 16, 143 21 C137 26, 129 26, 123 21 Z"
        strokeWidth="0.88"
        fill="currentColor"
        fillOpacity="0.26"
      />
      <path d="M125 21 H140" strokeWidth="0.55" opacity="0.6" />
      {/* Secondary vine tendril curl */}
      <path d="M108 26 C113 31, 119 32, 123 29" strokeWidth="0.68" opacity="0.7" />

      <path d="M26 56 C23 67, 26 76, 26 85 M25 104 C24 112, 22 119, 21 125" strokeWidth="0.88" />
      <path
        d="M21 123 C16 129, 16 137, 21 143 C26 137, 26 129, 21 123 Z"
        strokeWidth="0.88"
        fill="currentColor"
        fillOpacity="0.26"
      />
      <path d="M21 125 V140" strokeWidth="0.55" opacity="0.6" />
      <path d="M26 108 C31 113, 32 119, 29 123" strokeWidth="0.68" opacity="0.7" />
    </g>
  </svg>
);

const LotusTopClaspSvg: React.FC = () => (
  <svg viewBox="0 0 156 30" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M78 3 C82.5 11, 82.5 19, 78 26 C73.5 19, 73.5 11, 78 3 Z"
        strokeWidth="0.98"
        fill="currentColor"
        fillOpacity="0.26"
      />
      <path
        d="M78 24 C67 21, 62 13, 66 6 C72 11, 76 16, 78 24 Z M78 24 C89 21, 94 13, 90 6 C84 11, 80 16, 78 24 Z"
        strokeWidth="0.9"
        fill="currentColor"
        fillOpacity="0.17"
      />
      <path
        d="M74 24 C61 25, 53 19, 51 14 C59 14, 67 18, 74 24 Z M82 24 C95 25, 103 19, 105 14 C97 14, 89 18, 82 24 Z"
        strokeWidth="0.82"
        fill="currentColor"
        fillOpacity="0.11"
      />
      {/* Flanking stems & pointed lotus buds */}
      <path d="M52 17 C40 19, 29 17, 20 15 M104 17 C116 19, 127 17, 136 15" strokeWidth="0.85" />
      <path
        d="M20 15 C14 12, 9 12, 5 15 C9 18, 14 18, 20 15 Z"
        strokeWidth="0.8"
        fill="currentColor"
        fillOpacity="0.24"
      />
      <path
        d="M136 15 C142 12, 147 12, 151 15 C147 18, 142 18, 136 15 Z"
        strokeWidth="0.8"
        fill="currentColor"
        fillOpacity="0.24"
      />
    </g>
  </svg>
);

/* ========================================================================== */
/* 06. THỦY MẶC TRÚC MAI (ASYMMETRIC SEGMENTED BAMBOO + 5-PETAL HOA MAI)      */
/* ========================================================================== */

/** Segmented Ink Bamboo Corner (placed Top-Right & Bottom-Left for balanced literati flow) */
const InkBambooCornerSvg: React.FC = () => (
  <svg viewBox="0 0 150 150" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Main hollow segmented bamboo culm with prominent double-ring nodes (Mắt trúc) */}
      <path d="M16 144 L18 106 M23 144 L25 106" strokeWidth="1.2" />
      <path d="M17 142 L19 107 L24 107 L22 142 Z" fill="currentColor" fillOpacity="0.2" stroke="none" />
      <path d="M13 105 C18 107.5, 24 107.5, 28 104 M14 101.5 C19 104, 24 104, 27 100.5" strokeWidth="1.25" />

      <path d="M18 101 L22 62 M25 101 L29 62" strokeWidth="1.12" />
      <path d="M19 100 L23 63 L28 63 L24 100 Z" fill="currentColor" fillOpacity="0.18" stroke="none" />
      <path d="M17 61 C22 63.5, 28 63.5, 32 60 M18 57.5 C23 60, 27 60, 31 56.5" strokeWidth="1.25" />

      <path d="M22 57 L26 18 M29 57 L33 18" strokeWidth="1.05" />
      <path d="M23 56 L27 19 L32 19 L28 56 Z" fill="currentColor" fillOpacity="0.16" stroke="none" />
      <path d="M21 17 C26 19.5, 31 19.5, 35 16" strokeWidth="1.15" />

      {/* Slender background companion bamboo stalk */}
      <g opacity="0.68">
        <path d="M36 126 L41 82 L47 34" strokeWidth="2.1" />
        <path d="M33 82 C38 84.5, 43 84.5, 47 81 M39 51 C43 53.5, 48 53.5, 51 50" strokeWidth="1.15" />
      </g>

      {/* Delicate lateral bamboo shoots emerging strictly from nodes */}
      <path
        d="M27 59 C50 45, 76 32, 108 21 M44 51 C66 43, 90 40, 118 41 M30 25 C48 16, 68 11, 90 10 M24 89 C40 80, 56 78, 76 80"
        strokeWidth="0.9"
      />

      {/* Calligraphic lanceolate bamboo leaves (Lá trúc chữ Nhân / Cá) */}
      {[
        { d: 'M52 44 C65 28, 83 17, 104 11 C89 24, 71 35, 52 44 Z', op: 0.44 },
        { d: 'M62 39 C80 30, 100 27, 124 30 C104 37, 82 40, 62 39 Z', op: 0.34 },
        { d: 'M80 30 C98 17, 118 10, 142 11 C122 21, 102 28, 80 30 Z', op: 0.3 },
        { d: 'M69 43 C87 39, 107 43, 127 54 C107 53, 87 50, 69 43 Z', op: 0.36 },
        { d: 'M89 41 C107 33, 127 32, 144 38 C127 43, 107 44, 89 41 Z', op: 0.26 },
        { d: 'M36 23 C49 12, 65 6, 85 5 C69 15, 53 20, 36 23 Z', op: 0.42 },
        { d: 'M47 19 C62 16, 78 17, 96 23 C78 24, 62 23, 47 19 Z', op: 0.28 },
        { d: 'M41 80 C56 71, 74 69, 94 74 C76 80, 58 82, 41 80 Z', op: 0.34 },
        { d: 'M45 82 C58 82, 74 89, 87 100 C72 95, 57 90, 45 82 Z', op: 0.28 },
      ].map((leaf, i) => (
        <path key={i} d={leaf.d} fill="currentColor" fillOpacity={leaf.op} stroke="none" />
      ))}
    </g>
  </svg>
);

/** Gnarled Antique Plum Branch with 5-Petal Hoa Mai Blossoms (placed Top-Left & Bottom-Right) */
const InkPlumBlossomCornerSvg: React.FC = () => (
  <svg viewBox="0 0 150 150" fill="none" aria-hidden="true" className="w-full h-full">
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Expressive gnarled antique plum tree bough */}
      <path
        d="M142 17 C122 19, 107 30, 94 28 C79 26, 68 39, 50 37 C37 36, 26 30, 13 36"
        strokeWidth="2.1"
      />
      <path
        d="M100 29 C96 50, 107 68, 98 92 C94 103, 100 114, 94 127"
        strokeWidth="1.4"
      />
      <path
        d="M68 37 C59 52, 52 61, 39 72 M100 63 C85 70, 74 79, 63 90 M118 24 C122 39, 129 52, 127 70"
        strokeWidth="1.0"
      />

      {/* Authentic 5-Petal Vietnamese Hoa Mai blossoms with radiating stamens */}
      {[
        { cx: 61, cy: 39, r: 11 },
        { cx: 100, cy: 56, r: 10 },
        { cx: 41, cy: 70, r: 8.5 },
        { cx: 116, cy: 28, r: 9 },
        { cx: 76, cy: 81, r: 8 },
        { cx: 98, cy: 105, r: 7.5 },
      ].map((flower, idx) => (
        <g key={idx} transform={`translate(${flower.cx} ${flower.cy})`}>
          {[0, 72, 144, 216, 288].map((deg) => (
            <circle
              key={deg}
              cx={Math.cos(((deg - 90) * Math.PI) / 180) * (flower.r * 0.56)}
              cy={Math.sin(((deg - 90) * Math.PI) / 180) * (flower.r * 0.56)}
              r={flower.r * 0.44}
              fill="currentColor"
              fillOpacity="0.16"
              strokeWidth="0.75"
            />
          ))}
          {[18, 90, 162, 234, 306].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const sx = Math.cos(rad) * (flower.r * 0.42);
            const sy = Math.sin(rad) * (flower.r * 0.42);
            return (
              <g key={`st-${deg}`}>
                <line x1="0" y1="0" x2={sx} y2={sy} strokeWidth="0.55" />
                <circle cx={sx} cy={sy} r="1.05" fill="currentColor" stroke="none" />
              </g>
            );
          })}
          <circle cx="0" cy="0" r={flower.r * 0.16} fill="currentColor" fillOpacity="0.7" stroke="none" />
        </g>
      ))}

      {/* Unopened plum flower buds */}
      {[
        [22, 34, 3.3],
        [83, 24, 2.8],
        [127, 68, 3.1],
        [94, 125, 2.9],
        [61, 90, 2.6],
        [30, 37, 2.4],
      ].map(([bx, by, br], i) => (
        <circle
          key={i}
          cx={bx}
          cy={by}
          r={br}
          fill="currentColor"
          fillOpacity="0.42"
          strokeWidth="0.6"
        />
      ))}
    </g>
  </svg>
);

/* ========================================================================== */
/* MINI PREVIEW HELPER FOR CUSTOMIZER PICKER                                  */
/* ========================================================================== */

export const BorderCornerPreview: React.FC<{
  styleId: Exclude<BorderOverlayProps['styleId'], 'none'>;
  className?: string;
}> = ({ styleId, className = 'w-full h-full' }) => {
  switch (styleId) {
    case 'thin-single':
      return (
        <div className={className}>
          <ThinSingleCornerSvg />
        </div>
      );
    case 'woodblock-notched':
      return (
        <div className={className}>
          <WoodblockNotchedCornerSvg />
        </div>
      );
    case 'meander-seal':
      return (
        <div className={className}>
          <MeanderSealCornerSvg />
        </div>
      );
    case 'dragon-phoenix':
      return (
        <div className={className}>
          <ImperialDragonCornerSvg />
        </div>
      );
    case 'lotus-four-seasons':
      return (
        <div className={className}>
          <LotusFourSeasonsCornerSvg />
        </div>
      );
    case 'ink-bamboo-plum':
      return (
        <div className={className}>
          <InkBambooCornerSvg />
        </div>
      );
    default:
      return null;
  }
};

/* ========================================================================== */
/* RESPONSIVE SAFE-CLEARANCE PADDING CALCULATOR                               */
/* Guarantees text never touches or overlaps any border style on PC or Mobile */
/* ========================================================================== */

const MOBILE_BORDER_SCALE_MULTIPLIER = 0.66;

export interface BorderSafePadding {
  paddingX: number;
  paddingY: number;
}

export function computeBorderSafePadding(
  styleId: BorderStyleId,
  cornerScale = 100,
  isMobile = false
): BorderSafePadding {
  if (styleId === 'none') {
    return {
      paddingX: isMobile ? 16 : 40,
      paddingY: isMobile ? 20 : 36,
    };
  }

  const rawScale = Math.max(0.6, Math.min(1.6, cornerScale / 100));
  const effScale = rawScale * (isMobile ? MOBILE_BORDER_SCALE_MULTIPLIER : 1);
  const insetPx = isMobile ? 4 : 10; // matches inset-1 sm:inset-2.5
  const gapX = isMobile ? 16 : 26;
  const gapY = isMobile ? 18 : 28;

  switch (styleId) {
    case 'thin-single': {
      const cornerPx = Math.round(78 * effScale);
      const innerRail = Math.round((18 / 120) * cornerPx);
      return {
        paddingX: insetPx + innerRail + gapX,
        paddingY: insetPx + Math.round((24 / 120) * cornerPx) + gapY,
      };
    }
    case 'woodblock-notched': {
      const cornerPx = Math.round(92 * effScale);
      const innerRail = Math.round((18 / 132) * cornerPx);
      return {
        paddingX: insetPx + innerRail + gapX,
        paddingY: insetPx + Math.round((28 / 132) * cornerPx) + gapY,
      };
    }
    case 'meander-seal': {
      const cornerPx = Math.round(86 * effScale);
      const bandTop = Math.round((4 / 112) * cornerPx);
      const bandThickness = Math.round((29 / 112) * cornerPx);
      const bandInnerEdge = insetPx + bandTop + bandThickness;
      return {
        paddingX: bandInnerEdge + gapX,
        paddingY: bandInnerEdge + gapY + (isMobile ? 2 : 10),
      };
    }
    case 'dragon-phoenix': {
      const cornerPx = Math.round(108 * effScale);
      const sideBandEdge = Math.round((22 / 156) * cornerPx);
      return {
        paddingX: insetPx + sideBandEdge + gapX,
        paddingY: insetPx + Math.round((36 / 156) * cornerPx) + gapY,
      };
    }
    case 'lotus-four-seasons': {
      const cornerPx = Math.round(98 * effScale);
      const sideBandEdge = Math.round((22 / 148) * cornerPx);
      return {
        paddingX: insetPx + sideBandEdge + gapX,
        paddingY: insetPx + Math.round((32 / 148) * cornerPx) + gapY,
      };
    }
    case 'ink-bamboo-plum':
    default: {
      return {
        paddingX: insetPx + 14 + gapX,
        paddingY: insetPx + 18 + gapY,
      };
    }
  }
}

function useIsCompactViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return isMobile;
}

/* ========================================================================== */
/* MAIN BORDER OVERLAY COMPONENT (ALL 7 STYLES)                               */
/* ========================================================================== */

export const ChronicleBorderOverlay: React.FC<BorderOverlayProps> = ({
  styleId,
  cornerScale = 100,
  opacity = 80,
  color,
}) => {
  const uniqueId = useId().replace(/:/g, '');
  const isMobile = useIsCompactViewport();
  if (styleId === 'none') return null;

  const scaleFactor =
    Math.max(0.6, Math.min(1.6, cornerScale / 100)) *
    (isMobile ? MOBILE_BORDER_SCALE_MULTIPLIER : 1);
  const alpha = Math.max(0.05, Math.min(1, opacity / 100));

  const wrapperStyle: React.CSSProperties = {
    color: color || 'currentColor',
    opacity: alpha,
    WebkitPrintColorAdjust: 'exact',
    printColorAdjust: 'exact',
  };

  /* ------------------------------------------------------------------------ */
  /* 01. VIỀN ĐƠN MẢNH                                                        */
  /* ------------------------------------------------------------------------ */
  if (styleId === 'thin-single') {
    const cornerPx = Math.round(78 * scaleFactor);
    const outerOffset = Math.round((12 / 120) * cornerPx);
    const innerOffset = Math.round((17 / 120) * cornerPx);

    return (
      <div
        aria-hidden="true"
        data-border-id={uniqueId}
        className="pointer-events-none absolute inset-1 sm:inset-2.5 z-10 overflow-hidden select-none"
        style={wrapperStyle}
      >
        {/* Seamless 4 straight connecting rails spanning strictly between corners */}
        <div
          className="absolute"
          style={{
            top: outerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            height: 0,
            borderTop: '1.1px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            bottom: outerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            height: 0,
            borderBottom: '1.1px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            left: outerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            width: 0,
            borderLeft: '1.1px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            right: outerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            width: 0,
            borderRight: '1.1px solid currentColor',
          }}
        />

        {/* Whisper inner connecting hairlines */}
        <div
          className="absolute"
          style={{
            top: innerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderTop: '0.6px solid currentColor',
            opacity: 0.52,
          }}
        />
        <div
          className="absolute"
          style={{
            bottom: innerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderBottom: '0.6px solid currentColor',
            opacity: 0.52,
          }}
        />
        <div
          className="absolute"
          style={{
            left: innerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderLeft: '0.6px solid currentColor',
            opacity: 0.52,
          }}
        />
        <div
          className="absolute"
          style={{
            right: innerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderRight: '0.6px solid currentColor',
            opacity: 0.52,
          }}
        />

        {/* 4 Symmetrical filigree corners */}
        <div className="absolute top-0 left-0" style={{ width: cornerPx, height: cornerPx }}>
          <ThinSingleCornerSvg />
        </div>
        <div
          className="absolute top-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, 1)' }}
        >
          <ThinSingleCornerSvg />
        </div>
        <div
          className="absolute bottom-0 left-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(1, -1)' }}
        >
          <ThinSingleCornerSvg />
        </div>
        <div
          className="absolute bottom-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, -1)' }}
        >
          <ThinSingleCornerSvg />
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 02. MỘC BẢN GÓC KHUYẾT                                                   */
  /* ------------------------------------------------------------------------ */
  if (styleId === 'woodblock-notched') {
    const cornerPx = Math.round(92 * scaleFactor);
    const outerOffset = Math.round((8 / 132) * cornerPx);
    const innerOffset = Math.round((14 / 132) * cornerPx);
    const claspW = Math.round(112 * scaleFactor);
    const claspH = Math.round(22 * scaleFactor);

    return (
      <div
        aria-hidden="true"
        data-border-id={uniqueId}
        className="pointer-events-none absolute inset-1 sm:inset-2.5 z-10 overflow-hidden select-none"
        style={wrapperStyle}
      >
        {/* Outer woodblock rails connecting cleanly between the 4 stepped corners (NEVER cutting across notches!) */}
        <div
          className="absolute"
          style={{
            top: outerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderTop: '1.8px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            bottom: outerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderBottom: '1.8px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            left: outerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderLeft: '1.8px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            right: outerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderRight: '1.8px solid currentColor',
          }}
        />

        {/* Inner companion woodblock rails */}
        <div
          className="absolute"
          style={{
            top: innerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderTop: '0.9px solid currentColor',
            opacity: 0.85,
          }}
        />
        <div
          className="absolute"
          style={{
            bottom: innerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderBottom: '0.9px solid currentColor',
            opacity: 0.85,
          }}
        />
        <div
          className="absolute"
          style={{
            left: innerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderLeft: '0.9px solid currentColor',
            opacity: 0.85,
          }}
        />
        <div
          className="absolute"
          style={{
            right: innerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderRight: '0.9px solid currentColor',
            opacity: 0.85,
          }}
        />

        {/* Top & Bottom Ngọc Khánh center clasps */}
        <div
          className="absolute left-1/2 -translate-x-1/2 hidden sm:block"
          style={{ top: Math.max(0, outerOffset - 6), width: claspW, height: claspH }}
        >
          <JadeChimeClaspSvg />
        </div>
        <div
          className="absolute left-1/2 -translate-x-1/2 hidden sm:block"
          style={{
            bottom: Math.max(0, outerOffset - 6),
            width: claspW,
            height: claspH,
            transform: 'translateX(-50%) scaleY(-1)',
          }}
        >
          <JadeChimeClaspSvg />
        </div>

        {/* 4 Stepped Notched Woodblock Corners with Hoa Thị & Hanging Tassel */}
        <div className="absolute top-0 left-0" style={{ width: cornerPx, height: cornerPx }}>
          <WoodblockNotchedCornerSvg />
        </div>
        <div
          className="absolute top-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, 1)' }}
        >
          <WoodblockNotchedCornerSvg />
        </div>
        <div
          className="absolute bottom-0 left-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(1, -1)' }}
        >
          <WoodblockNotchedCornerSvg />
        </div>
        <div
          className="absolute bottom-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, -1)' }}
        >
          <WoodblockNotchedCornerSvg />
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 03. TRIỆN HỒI VĂN (FULL 4-SIDE CONTINUOUS CHỮ VẠN MEANDER BAND)          */
  /* ------------------------------------------------------------------------ */
  if (styleId === 'meander-seal') {
    const cornerPx = Math.round(86 * scaleFactor);
    const unitPx = Math.max(12, Math.round((20 / 112) * cornerPx));
    const bandTop = Math.round((4 / 112) * cornerPx);
    const bandThickness = Math.round((29 / 112) * cornerPx);
    const claspW = Math.round(118 * scaleFactor);
    const claspH = Math.round(23 * scaleFactor);

    return (
      <div
        aria-hidden="true"
        data-border-id={uniqueId}
        className="pointer-events-none absolute inset-1 sm:inset-2.5 z-10 overflow-hidden select-none"
        style={wrapperStyle}
      >
        {/* Top Continuous Repeating Hồi Văn Meander Band */}
        <svg
          className="absolute"
          style={{
            top: bandTop,
            left: cornerPx - 1,
            width: `calc(100% - ${(cornerPx - 1) * 2}px)`,
            height: bandThickness,
          }}
        >
          <defs>
            <pattern
              id={`meander-h-${uniqueId}`}
              width={unitPx}
              height={bandThickness}
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0.8" x2={unitPx} y2="0.8" stroke="currentColor" strokeWidth="1.6" />
              <line
                x1="0"
                y1={bandThickness * 0.16}
                x2={unitPx}
                y2={bandThickness * 0.16}
                stroke="currentColor"
                strokeWidth="0.7"
                opacity="0.78"
              />
              <path
                d={`M0 ${bandThickness * 0.74} V${bandThickness * 0.25} H${unitPx * 0.85} V${bandThickness * 0.62} H${unitPx * 0.28} V${bandThickness * 0.39} H${unitPx * 0.63} V${bandThickness * 0.51} H${unitPx * 0.45}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="0.95"
                strokeLinecap="square"
              />
              <line
                x1="0"
                y1={bandThickness * 0.85}
                x2={unitPx}
                y2={bandThickness * 0.85}
                stroke="currentColor"
                strokeWidth="1.0"
              />
              <line
                x1="0"
                y1={bandThickness - 0.6}
                x2={unitPx}
                y2={bandThickness - 0.6}
                stroke="currentColor"
                strokeWidth="0.55"
                opacity="0.6"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#meander-h-${uniqueId})`} />
        </svg>

        {/* Bottom Continuous Repeating Hồi Văn Meander Band (Mirrored Vertically) */}
        <svg
          className="absolute"
          style={{
            bottom: bandTop,
            left: cornerPx - 1,
            width: `calc(100% - ${(cornerPx - 1) * 2}px)`,
            height: bandThickness,
            transform: 'scaleY(-1)',
          }}
        >
          <rect width="100%" height="100%" fill={`url(#meander-h-${uniqueId})`} />
        </svg>

        {/* Left Continuous Repeating Hồi Văn Meander Band */}
        <svg
          className="absolute"
          style={{
            left: bandTop,
            top: cornerPx - 1,
            width: bandThickness,
            height: `calc(100% - ${(cornerPx - 1) * 2}px)`,
          }}
        >
          <defs>
            <pattern
              id={`meander-v-${uniqueId}`}
              width={bandThickness}
              height={unitPx}
              patternUnits="userSpaceOnUse"
            >
              <line x1="0.8" y1="0" x2="0.8" y2={unitPx} stroke="currentColor" strokeWidth="1.6" />
              <line
                x1={bandThickness * 0.16}
                y1="0"
                x2={bandThickness * 0.16}
                y2={unitPx}
                stroke="currentColor"
                strokeWidth="0.7"
                opacity="0.78"
              />
              <path
                d={`M${bandThickness * 0.74} 0 H${bandThickness * 0.25} V${unitPx * 0.85} H${bandThickness * 0.62} V${unitPx * 0.28} H${bandThickness * 0.39} V${unitPx * 0.63} H${bandThickness * 0.51} V${unitPx * 0.45}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="0.95"
                strokeLinecap="square"
              />
              <line
                x1={bandThickness * 0.85}
                y1="0"
                x2={bandThickness * 0.85}
                y2={unitPx}
                stroke="currentColor"
                strokeWidth="1.0"
              />
              <line
                x1={bandThickness - 0.6}
                y1="0"
                x2={bandThickness - 0.6}
                y2={unitPx}
                stroke="currentColor"
                strokeWidth="0.55"
                opacity="0.6"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#meander-v-${uniqueId})`} />
        </svg>

        {/* Right Continuous Repeating Hồi Văn Meander Band (Mirrored Horizontally) */}
        <svg
          className="absolute"
          style={{
            right: bandTop,
            top: cornerPx - 1,
            width: bandThickness,
            height: `calc(100% - ${(cornerPx - 1) * 2}px)`,
            transform: 'scaleX(-1)',
          }}
        >
          <rect width="100%" height="100%" fill={`url(#meander-v-${uniqueId})`} />
        </svg>

        {/* Top & Bottom Ngọc Khánh Center Clasps */}
        <div
          className="absolute left-1/2 -translate-x-1/2 hidden sm:block"
          style={{ top: bandTop + bandThickness - 2, width: claspW, height: claspH }}
        >
          <JadeChimeClaspSvg />
        </div>
        <div
          className="absolute left-1/2 -translate-x-1/2 hidden sm:block"
          style={{
            bottom: bandTop + bandThickness - 2,
            width: claspW,
            height: claspH,
            transform: 'translateX(-50%) scaleY(-1)',
          }}
        >
          <JadeChimeClaspSvg />
        </div>

        {/* 4 Chữ Vạn Meander Seal Corners */}
        <div className="absolute top-0 left-0" style={{ width: cornerPx, height: cornerPx }}>
          <MeanderSealCornerSvg />
        </div>
        <div
          className="absolute top-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, 1)' }}
        >
          <MeanderSealCornerSvg />
        </div>
        <div
          className="absolute bottom-0 left-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(1, -1)' }}
        >
          <MeanderSealCornerSvg />
        </div>
        <div
          className="absolute bottom-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, -1)' }}
        >
          <MeanderSealCornerSvg />
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 04. RỒNG PHƯỢNG & CHÂU (LƯỠNG LONG TRÊN · PHƯỢNG HOÀNG & THỦY BA DƯỚI)   */
  /* ------------------------------------------------------------------------ */
  if (styleId === 'dragon-phoenix') {
    const cornerPx = Math.round(108 * scaleFactor);
    const outerOffset = Math.round((5 / 156) * cornerPx);
    const innerOffset = Math.round((11 / 156) * cornerPx);
    const sideBandW = Math.max(9, Math.round((13 / 156) * cornerPx));
    const sideUnitH = Math.max(26, Math.round(36 * scaleFactor));
    const pearlW = Math.round(138 * scaleFactor);
    const pearlH = Math.round(30 * scaleFactor);
    const waveW = Math.round(184 * scaleFactor);
    const waveH = Math.round(26 * scaleFactor);

    return (
      <div
        aria-hidden="true"
        data-border-id={uniqueId}
        className="pointer-events-none absolute inset-1 sm:inset-2.5 z-10 overflow-hidden select-none"
        style={wrapperStyle}
      >
        {/* Seamless double imperial perimeter rails between corners */}
        <div
          className="absolute"
          style={{
            top: outerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderTop: '1.5px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            bottom: outerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderBottom: '1.5px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            left: outerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderLeft: '1.5px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            right: outerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderRight: '1.5px solid currentColor',
          }}
        />

        <div
          className="absolute"
          style={{
            top: innerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderTop: '0.75px solid currentColor',
            opacity: 0.68,
          }}
        />
        <div
          className="absolute"
          style={{
            bottom: innerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderBottom: '0.75px solid currentColor',
            opacity: 0.68,
          }}
        />

        {/* Left & Right Continuous Imperial Vân Khánh Cloud-Scroll Filigree Bands */}
        <svg
          className="absolute"
          style={{
            left: innerOffset - 1,
            top: cornerPx - 1,
            width: sideBandW,
            height: `calc(100% - ${(cornerPx - 1) * 2}px)`,
          }}
        >
          <defs>
            <pattern
              id={`dp-cloud-v-${uniqueId}`}
              width={sideBandW}
              height={sideUnitH}
              patternUnits="userSpaceOnUse"
            >
              <line x1="0.8" y1="0" x2="0.8" y2={sideUnitH} stroke="currentColor" strokeWidth="0.75" opacity="0.7" />
              <path
                d={`M${sideBandW * 0.25} 0 C${sideBandW * 0.85} ${sideUnitH * 0.14}, ${sideBandW * 0.88} ${sideUnitH * 0.34}, ${sideBandW * 0.32} ${sideUnitH * 0.48} C${sideBandW * 0.72} ${sideUnitH * 0.56}, ${sideBandW * 0.86} ${sideUnitH * 0.78}, ${sideBandW * 0.25} ${sideUnitH}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="0.85"
                strokeLinecap="round"
                opacity="0.78"
              />
              <circle
                cx={sideBandW * 0.52}
                cy={sideUnitH * 0.25}
                r={Math.max(1.2, sideBandW * 0.13)}
                fill="currentColor"
                fillOpacity="0.28"
              />
              <path
                d={`M${sideBandW * 0.22} ${sideUnitH * 0.72} Q${sideBandW * 0.58} ${sideUnitH * 0.68} ${sideBandW * 0.48} ${sideUnitH * 0.84}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="0.65"
                opacity="0.6"
              />
              <line
                x1={sideBandW - 0.6}
                y1="0"
                x2={sideBandW - 0.6}
                y2={sideUnitH}
                stroke="currentColor"
                strokeWidth="0.55"
                opacity="0.45"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#dp-cloud-v-${uniqueId})`} />
        </svg>
        <svg
          className="absolute"
          style={{
            right: innerOffset - 1,
            top: cornerPx - 1,
            width: sideBandW,
            height: `calc(100% - ${(cornerPx - 1) * 2}px)`,
            transform: 'scaleX(-1)',
          }}
        >
          <rect width="100%" height="100%" fill={`url(#dp-cloud-v-${uniqueId})`} />
        </svg>

        {/* Top-Center Flaming Imperial Pearl (Ngọc Minh Châu Bốc Lửa) */}
        <div
          className="absolute left-1/2 -translate-x-1/2"
          style={{ top: Math.max(0, outerOffset - 2), width: pearlW, height: pearlH }}
        >
          <FlamingPearlClaspSvg />
        </div>

        {/* Bottom-Center Royal Tidal Waves (Sóng nước thủy ba cung đình) */}
        <div
          className="absolute left-1/2 -translate-x-1/2"
          style={{ bottom: outerOffset + 1, width: waveW, height: waveH }}
        >
          <RoyalThuyBaWaveSvg />
        </div>

        {/* TOP CORNERS: Pair of Imperial Dragons facing Flaming Pearl */}
        <div className="absolute top-0 left-0" style={{ width: cornerPx, height: cornerPx }}>
          <ImperialDragonCornerSvg />
        </div>
        <div
          className="absolute top-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, 1)' }}
        >
          <ImperialDragonCornerSvg />
        </div>

        {/* BOTTOM CORNERS: Pair of Dancing Imperial Phoenixes */}
        <div className="absolute bottom-0 left-0" style={{ width: cornerPx, height: cornerPx }}>
          <ImperialPhoenixCornerSvg />
        </div>
        <div
          className="absolute bottom-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, 1)' }}
        >
          <ImperialPhoenixCornerSvg />
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 05. ĐÀI SEN TỨ QUÝ (LOTUS CORNERS + SIDE VINE SCROLL + TOP/BOTTOM CLASP) */
  /* ------------------------------------------------------------------------ */
  if (styleId === 'lotus-four-seasons') {
    const cornerPx = Math.round(98 * scaleFactor);
    const outerOffset = Math.round((5 / 148) * cornerPx);
    const innerOffset = Math.round((11 / 148) * cornerPx);
    const sideBandW = Math.max(9, Math.round((13 / 148) * cornerPx));
    const sideUnitH = Math.max(28, Math.round(40 * scaleFactor));
    const claspW = Math.round(130 * scaleFactor);
    const claspH = Math.round(24 * scaleFactor);
    const waveW = Math.round(178 * scaleFactor);
    const waveH = Math.round(24 * scaleFactor);

    return (
      <div
        aria-hidden="true"
        data-border-id={uniqueId}
        className="pointer-events-none absolute inset-1 sm:inset-2.5 z-10 overflow-hidden select-none"
        style={wrapperStyle}
      >
        {/* Outer solid perimeter rails */}
        <div
          className="absolute"
          style={{
            top: outerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderTop: '1.35px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            bottom: outerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderBottom: '1.35px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            left: outerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderLeft: '1.35px solid currentColor',
          }}
        />
        <div
          className="absolute"
          style={{
            right: outerOffset,
            top: cornerPx - 1,
            bottom: cornerPx - 1,
            borderRight: '1.35px solid currentColor',
          }}
        />

        <div
          className="absolute"
          style={{
            top: innerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderTop: '0.75px solid currentColor',
            opacity: 0.6,
          }}
        />
        <div
          className="absolute"
          style={{
            bottom: innerOffset,
            left: cornerPx - 1,
            right: cornerPx - 1,
            borderBottom: '0.75px solid currentColor',
            opacity: 0.6,
          }}
        />

        {/* Left & Right Continuous Dây Lá Sen Tứ Quý Vine Scroll Bands */}
        <svg
          className="absolute"
          style={{
            left: innerOffset - 1,
            top: cornerPx - 1,
            width: sideBandW,
            height: `calc(100% - ${(cornerPx - 1) * 2}px)`,
          }}
        >
          <defs>
            <pattern
              id={`lotus-vine-v-${uniqueId}`}
              width={sideBandW}
              height={sideUnitH}
              patternUnits="userSpaceOnUse"
            >
              <line x1="0.8" y1="0" x2="0.8" y2={sideUnitH} stroke="currentColor" strokeWidth="0.7" opacity="0.6" />
              {/* S-curve botanical lotus vine stem */}
              <path
                d={`M${sideBandW * 0.45} 0 C${sideBandW * 0.78} ${sideUnitH * 0.22}, ${sideBandW * 0.16} ${sideUnitH * 0.52}, ${sideBandW * 0.45} ${sideUnitH}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="0.85"
                opacity="0.76"
              />
              {/* Delicate lotus petal leaf budding off vine */}
              <path
                d={`M${sideBandW * 0.55} ${sideUnitH * 0.24} C${sideBandW * 0.92} ${sideUnitH * 0.18}, ${sideBandW * 0.92} ${sideUnitH * 0.36}, ${sideBandW * 0.52} ${sideUnitH * 0.38} Z`}
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="0.6"
              />
              <path
                d={`M${sideBandW * 0.36} ${sideUnitH * 0.68} C${sideBandW * 0.85} ${sideUnitH * 0.62}, ${sideBandW * 0.85} ${sideUnitH * 0.82}, ${sideBandW * 0.38} ${sideUnitH * 0.82} Z`}
                fill="currentColor"
                fillOpacity="0.16"
                stroke="currentColor"
                strokeWidth="0.55"
              />
              <line
                x1={sideBandW - 0.6}
                y1="0"
                x2={sideBandW - 0.6}
                y2={sideUnitH}
                stroke="currentColor"
                strokeWidth="0.5"
                opacity="0.4"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#lotus-vine-v-${uniqueId})`} />
        </svg>
        <svg
          className="absolute"
          style={{
            right: innerOffset - 1,
            top: cornerPx - 1,
            width: sideBandW,
            height: `calc(100% - ${(cornerPx - 1) * 2}px)`,
            transform: 'scaleX(-1)',
          }}
        >
          <rect width="100%" height="100%" fill={`url(#lotus-vine-v-${uniqueId})`} />
        </svg>

        {/* Top-Center Blooming Lotus Medallion Clasp */}
        <div
          className="absolute left-1/2 -translate-x-1/2"
          style={{ top: outerOffset + 1, width: claspW, height: claspH }}
        >
          <LotusTopClaspSvg />
        </div>

        {/* Bottom-Center Thủy Ba Water Wave Band */}
        <div
          className="absolute left-1/2 -translate-x-1/2"
          style={{ bottom: outerOffset + 1, width: waveW, height: waveH }}
        >
          <RoyalThuyBaWaveSvg />
        </div>

        {/* 4 Blooming Lotus & Veined Leaf Corners */}
        <div className="absolute top-0 left-0" style={{ width: cornerPx, height: cornerPx }}>
          <LotusFourSeasonsCornerSvg />
        </div>
        <div
          className="absolute top-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, 1)' }}
        >
          <LotusFourSeasonsCornerSvg />
        </div>
        <div
          className="absolute bottom-0 left-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(1, -1)' }}
        >
          <LotusFourSeasonsCornerSvg />
        </div>
        <div
          className="absolute bottom-0 right-0"
          style={{ width: cornerPx, height: cornerPx, transform: 'scale(-1, -1)' }}
        >
          <LotusFourSeasonsCornerSvg />
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 06. THỦY MẶC TRÚC MAI ('ink-bamboo-plum')                                */
  /* Asymmetric literati composition: Bamboo (TR & BL) + Hoa Mai (TL & BR)    */
  /* ------------------------------------------------------------------------ */
  const inkCornerPx = Math.round(104 * scaleFactor);

  return (
    <div
      aria-hidden="true"
      data-border-id={uniqueId}
      className="pointer-events-none absolute inset-1 sm:inset-2.5 z-10 overflow-hidden select-none"
      style={wrapperStyle}
    >
      {/* Whisper-thin scholar's ink wash bounding frame */}
      <div
        className="absolute inset-[6px] rounded-[2px]"
        style={{ border: '1px solid currentColor', opacity: 0.42 }}
      />
      <div
        className="absolute inset-[10px] rounded-[1px]"
        style={{ border: '0.5px solid currentColor', opacity: 0.24 }}
      />

      {/* Delicate mid-side drifting 5-petal Hoa Mai blossoms & bamboo leaf spray */}
      <svg
        viewBox="0 0 28 84"
        fill="none"
        className="absolute left-[4px] top-1/2 -translate-y-1/2 opacity-55"
        style={{ width: Math.round(20 * scaleFactor), height: Math.round(62 * scaleFactor) }}
      >
        <path d="M5 10 C12 24, 9 44, 6 74" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
        <g transform="translate(13 28)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <circle
              key={deg}
              cx={Math.cos(((deg - 90) * Math.PI) / 180) * 3.1}
              cy={Math.sin(((deg - 90) * Math.PI) / 180) * 3.1}
              r="2.3"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="0.55"
            />
          ))}
          <circle cx="0" cy="0" r="1.1" fill="currentColor" fillOpacity="0.6" />
        </g>
        <path d="M9 52 C17 48, 23 48, 26 52 C20 55, 14 55, 9 52 Z" fill="currentColor" fillOpacity="0.32" />
        <path d="M8 58 C15 58, 21 62, 24 67 C17 65, 12 62, 8 58 Z" fill="currentColor" fillOpacity="0.24" />
      </svg>
      <svg
        viewBox="0 0 28 84"
        fill="none"
        className="absolute right-[4px] top-1/2 -translate-y-1/2 opacity-55"
        style={{
          width: Math.round(20 * scaleFactor),
          height: Math.round(62 * scaleFactor),
          transform: 'translateY(-50%) scaleX(-1)',
        }}
      >
        <path d="M5 10 C12 24, 9 44, 6 74" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
        <g transform="translate(13 54)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <circle
              key={deg}
              cx={Math.cos(((deg - 90) * Math.PI) / 180) * 3.1}
              cy={Math.sin(((deg - 90) * Math.PI) / 180) * 3.1}
              r="2.3"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="0.55"
            />
          ))}
          <circle cx="0" cy="0" r="1.1" fill="currentColor" fillOpacity="0.6" />
        </g>
        <path d="M9 26 C17 22, 23 22, 26 26 C20 29, 14 29, 9 26 Z" fill="currentColor" fillOpacity="0.32" />
        <path d="M8 32 C15 32, 21 36, 24 41 C17 39, 12 36, 8 32 Z" fill="currentColor" fillOpacity="0.24" />
      </svg>

      {/* Top-Left: Gnarled Antique Plum Branch & 5-Petal Hoa Mai */}
      <div
        className="absolute top-0 left-0"
        style={{ width: inkCornerPx, height: inkCornerPx, transform: 'scale(-1, 1)' }}
      >
        <InkPlumBlossomCornerSvg />
      </div>

      {/* Top-Right: Segmented Bamboo Stalks & Calligraphic Leaves */}
      <div
        className="absolute top-0 right-0"
        style={{ width: inkCornerPx, height: inkCornerPx, transform: 'scale(-1, 1)' }}
      >
        <InkBambooCornerSvg />
      </div>

      {/* Bottom-Left: Segmented Bamboo Stalks rising gracefully */}
      <div
        className="absolute bottom-0 left-0"
        style={{ width: inkCornerPx, height: inkCornerPx, transform: 'scale(1, -1)' }}
      >
        <InkBambooCornerSvg />
      </div>

      {/* Bottom-Right: Gnarled Antique Plum Branch & 5-Petal Hoa Mai */}
      <div
        className="absolute bottom-0 right-0"
        style={{ width: inkCornerPx, height: inkCornerPx, transform: 'scale(1, -1)' }}
      >
        <InkPlumBlossomCornerSvg />
      </div>
    </div>
  );
};
