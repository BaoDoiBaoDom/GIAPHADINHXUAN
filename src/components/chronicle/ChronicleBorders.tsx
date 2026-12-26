import React, { useId } from 'react';
import type { ChronicleBorderStyle } from '../../types/chronicleTheme';

/**
 * Museum-Grade Vietnamese Heritage Page Borders & Chapter Dividers (100% Inline SVG).
 * Every corner motif, mid-edge clasp, and repeating rail is drafted faithfully after
 * authentic Vietnamese archival prototypes (Sắc Phong, Mộc Bản triều Nguyễn, Hồi Văn,
 * Liên Hoa, Trúc Mai Thủy Mặc) using `currentColor` for dynamic palette & print support.
 */

/* ========================================================================== */
/* 1. MỘC BẢN GÓC KHUYẾT & HOA THỊ (DOUBLE-CLASSIC)                           */
/* ========================================================================== */

const ClassicWoodblockCornerSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 88 88" fill="none" aria-hidden="true" className="w-full h-full">
    {/* Classic stepped indented woodblock book frame (Góc khuyết Mộc bản triều Nguyễn) */}
    <path
      d="M2 86 V24 H16 V16 H24 V2 H86"
      stroke="currentColor"
      strokeWidth={strokeWidth * 1.35}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <path
      d="M8 86 V30 H22 V22 H30 V8 H86"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.85}
      strokeOpacity="0.86"
      strokeLinecap="square"
    />
    <path
      d="M14 74 V35 H27 V27 H35 V14 H74"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.55}
      strokeOpacity="0.55"
    />
    {/* Outer recessed corner seal square (Khung ấn góc) */}
    <rect
      x="3"
      y="3"
      width="17"
      height="17"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.85}
      fill="currentColor"
      fillOpacity="0.09"
    />
    {/* 8-Petal Hoa Thị (Traditional rosette inside the corner square) */}
    <g transform="translate(11.5 11.5)">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <path
          key={deg}
          d="M0 -1.5 C1.5 -3.5, 1.5 -5.8, 0 -7 C-1.5 -5.8, -1.5 -3.5, 0 -1.5 Z"
          fill="currentColor"
          fillOpacity={deg % 90 === 0 ? 0.55 : 0.3}
          transform={`rotate(${deg})`}
        />
      ))}
      <circle cx="0" cy="0" r="1.7" fill="currentColor" />
    </g>
    {/* Inner corner Ruyi scroll (Hoa văn Như Ý ôm góc trong) */}
    <path
      d="M32 32 C38 28, 45 30, 46 36 C47 41, 41 46, 36 45 C30 44, 28 38, 32 32 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.78}
      fill="currentColor"
      fillOpacity="0.14"
    />
    <path
      d="M35 35 C39 33, 42 36, 40 39 C38 41, 35 40, 35 37"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.65}
      strokeLinecap="round"
    />
    {/* Fine rail beads */}
    <circle cx="52" cy="14" r="1.6" fill="currentColor" fillOpacity="0.7" />
    <circle cx="64" cy="14" r="1.2" fill="currentColor" fillOpacity="0.5" />
    <circle cx="14" cy="52" r="1.6" fill="currentColor" fillOpacity="0.7" />
    <circle cx="14" cy="64" r="1.2" fill="currentColor" fillOpacity="0.5" />
  </svg>
);

/* ========================================================================== */
/* 2. TRIỆN HỒI VĂN & NGỌC KHÁNH (MEANDER-FRET)                               */
/* ========================================================================== */

const MeanderCornerBlockSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 104 104" fill="none" aria-hidden="true" className="w-full h-full">
    {/* Double solid perimeter rails */}
    <path d="M2 102 V2 H102" stroke="currentColor" strokeWidth={strokeWidth * 1.35} strokeLinecap="square" />
    <path d="M8 102 V8 H102" stroke="currentColor" strokeWidth={strokeWidth * 0.85} strokeLinecap="square" />
    <rect x="2" y="2" width="6" height="6" fill="currentColor" fillOpacity="0.45" />

    {/* Authentic interlocking Chữ Vạn / Hồi Văn corner key */}
    <path
      d="M14 98 V14 H98"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.95}
      strokeLinecap="square"
    />
    <path
      d="M14 38 H38 V14 M20 14 V32 H32 V20 H25 V27 H28"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.95}
      strokeLinecap="square"
    />
    {/* Upper fret arm (Chữ Công / Hồi văn ngang) */}
    <path
      d="M44 14 V30 H64 V18 H50 V25 H58 V22 M70 14 V30 H90 V18 H76 V25 H84 V22 M96 14 V30"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.92}
      strokeLinecap="square"
    />
    {/* Left fret arm (Chữ Công / Hồi văn dọc) */}
    <path
      d="M14 44 H30 V64 H18 V50 H25 V58 H22 M14 70 H30 V90 H18 V76 H25 V84 H22 M14 96 H30"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.92}
      strokeLinecap="square"
    />
    {/* Inner architectural frame enclosing fret band */}
    <path
      d="M36 98 V36 H98"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.85}
      strokeLinecap="square"
      strokeOpacity="0.82"
    />
    {/* Inner corner miniature seal diamond (Triện góc trong) */}
    <path
      d="M44 54 V44 H54 M44 49 H49 V44"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.8}
      strokeLinecap="square"
      strokeOpacity="0.72"
    />
    <rect
      x="48"
      y="48"
      width="7"
      height="7"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.65}
    />
  </svg>
);

/** Traditional Vietnamese Jade Chime Clasp (Ngọc Khánh) for Meander & Classic mid-edges */
const JadeChimeClaspSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 132 28" fill="none" aria-hidden="true" className="w-full h-full">
    <path
      d="M6 14 L22 7 L40 10 L66 3 L92 10 L110 7 L126 14 L110 21 L92 18 L66 25 L40 18 L22 21 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.95}
      fill="currentColor"
      fillOpacity="0.16"
      strokeLinejoin="round"
    />
    <path
      d="M24 14 L44 11 L66 7 L88 11 L108 14 L88 17 L66 21 L44 17 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.72}
      fill="currentColor"
      fillOpacity="0.14"
    />
    <rect
      x="61.5"
      y="9.5"
      width="9"
      height="9"
      transform="rotate(45 66 14)"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.8}
      fill="currentColor"
      fillOpacity="0.34"
    />
    <circle cx="38" cy="14" r="1.7" fill="currentColor" fillOpacity="0.7" />
    <circle cx="94" cy="14" r="1.7" fill="currentColor" fillOpacity="0.7" />
  </svg>
);

/* ========================================================================== */
/* 3. RỒNG PHƯỢNG & NGỌC MINH CHÂU (DRAGON-PHOENIX IMPERIAL CORNERS)          */
/* ========================================================================== */

/**
 * Authentic Vietnamese Imperial Dragon Corner (Rồng Thời Lý – Nguyễn — Top Corners):
 * Clearly recognizable Dragon Head facing the top-center Flaming Pearl:
 * upturned snout, open jaws with fangs, fierce eye, branched antlers, long flowing whiskers,
 * fiery mane, scaled S-curved neck/body, grasping 4-clawed talon, and swirling clouds.
 */
const ImperialDragonCornerSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 144 144" fill="none" aria-hidden="true" className="w-full h-full">
    {/* Double imperial outer border rails */}
    <path d="M3 140 V3 H140" stroke="currentColor" strokeWidth={strokeWidth * 1.25} strokeLinecap="square" />
    <path d="M10 134 V10 H134" stroke="currentColor" strokeWidth={strokeWidth * 0.75} strokeOpacity="0.72" />

    {/* === DRAGON HEAD (facing RIGHT toward top-center Flaming Pearl) === */}
    <g>
      {/* Upper snout, crest, and brow */}
      <path
        d="M68 24 C75 18, 86 17, 94 20 C100 22, 108 18, 114 14 C113 21, 109 26, 102 28 C109 29, 116 27, 121 24 C118 30, 111 33, 102 33 H84"
        stroke="currentColor"
        strokeWidth={strokeWidth * 1.05}
        fill="currentColor"
        fillOpacity="0.22"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Open lower jaw with sharp fang & tongue */}
      <path
        d="M84 36 C92 37, 102 38, 111 36 C115 35, 118 33, 119 31 C115 39, 105 43, 93 42 C85 41, 79 38, 74 34"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.95}
        fill="currentColor"
        fillOpacity="0.16"
        strokeLinecap="round"
      />
      {/* Upper & lower dragon fangs */}
      <path d="M109 32 L107 36 M103 33 L102 36 M105 38 L106 35" stroke="currentColor" strokeWidth={strokeWidth * 0.85} />
      {/* Fiery breath / tongue */}
      <path d="M113 31 C119 30, 124 28, 130 29 C125 32, 120 33, 115 33" stroke="currentColor" strokeWidth={strokeWidth * 0.75} strokeLinecap="round" />

      {/* Fierce glowing almond dragon eye & brow ridge */}
      <path d="M84 25 C88 22, 94 22, 97 25 C94 27.5, 88 27.5, 84 25 Z" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth={strokeWidth * 0.8} />
      <circle cx="91" cy="25" r="1.7" fill="currentColor" />
      <path d="M81 22 C86 18, 94 18, 99 22" stroke="currentColor" strokeWidth={strokeWidth * 0.85} strokeLinecap="round" />

      {/* Branched deer-like Imperial Antlers (Sừng Rồng) sweeping back */}
      <path
        d="M78 21 C71 14, 62 12, 52 14 M68 15 C64 11, 59 10, 55 11 M74 18 C70 12, 67 9, 63 8"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.95}
        strokeLinecap="round"
      />

      {/* Long flowing Dragon Whiskers (Râu Rồng) */}
      <path
        d="M110 26 C118 22, 128 19, 136 16 M106 39 C116 44, 126 44, 134 39"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.8}
        strokeLinecap="round"
      />
      {/* Chin beard tufts */}
      <path d="M90 42 C92 48, 96 51, 102 52 M84 41 C85 46, 88 49, 92 50" stroke="currentColor" strokeWidth={strokeWidth * 0.72} strokeLinecap="round" />

      {/* Flaming neck mane (Bờm lửa Rồng) */}
      <path
        d="M66 25 C58 19, 50 18, 42 22 C49 24, 54 27, 58 31 M56 32 C46 26, 36 27, 29 33 C37 34, 44 36, 49 41 M46 43 C36 39, 28 42, 22 49 C31 49, 38 51, 43 56"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.82}
        fill="currentColor"
        fillOpacity="0.14"
        strokeLinecap="round"
      />
    </g>

    {/* === SERPENTINE SCALED DRAGON BODY curving down the left frame === */}
    <g>
      <path
        d="M72 34 C54 34, 42 42, 34 56 C24 72, 22 92, 30 112 C34 122, 28 132, 18 138 C24 128, 22 118, 17 104 C12 86, 14 66, 25 48 C35 32, 50 24, 68 24"
        stroke="currentColor"
        strokeWidth={strokeWidth * 1.1}
        fill="currentColor"
        fillOpacity="0.18"
        strokeLinecap="round"
      />
      {/* Dorsal spine ridge along outer curve */}
      <path
        d="M23 50 L16 48 M18 64 L11 63 M15 79 L9 80 M16 95 L10 98 M20 110 L14 114"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.85}
        strokeLinecap="round"
      />
      {/* Engraved fish-scale arcs (Vảy Rồng) inside body */}
      <path
        d="M44 38 C46 42, 42 46, 38 45 M34 52 C37 56, 33 61, 29 59 M26 68 C29 72, 26 77, 22 76 M23 84 C27 88, 25 93, 21 92 M25 100 C29 103, 28 108, 24 108"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.72}
        strokeOpacity="0.78"
        strokeLinecap="round"
      />
      {/* Grasping 4-clawed Dragon Foreleg & Talon (Chân Rồng) */}
      <path
        d="M34 64 C44 62, 53 66, 58 74 M58 74 L66 70 M58 74 L67 76 M58 74 L63 82 M58 74 L55 82"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.92}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>

    {/* === AUSPICIOUS CLOUD CURLS (Vân Mây) framing the dragon === */}
    <path
      d="M15 21 C18 14, 27 14, 30 20 C35 16, 42 18, 42 24 C36 26, 30 26, 24 29 C18 28, 14 25, 15 21 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.78}
      fill="currentColor"
      fillOpacity="0.16"
    />
    <path
      d="M44 86 C52 82, 60 86, 59 94 C58 99, 51 101, 47 97 C44 94, 46 90, 50 91"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.78}
      strokeLinecap="round"
    />
    <path
      d="M34 122 C41 116, 50 118, 52 125 C46 128, 39 128, 34 122 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.72}
      fill="currentColor"
      fillOpacity="0.14"
    />
  </svg>
);

/**
 * Authentic Vietnamese Imperial Phoenix Corner (Phượng Hoàng — Bottom Corners):
 * Clearly recognizable Phoenix Head with swept triple crown, graceful curved beak & neck,
 * layered fanned wings with individual feathers, and 3 long eye-spotted peacock tail plumes!
 */
const ImperialPhoenixCornerSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 144 144" fill="none" aria-hidden="true" className="w-full h-full">
    {/* Double imperial outer border rails (bottom-left orientation) */}
    <path d="M3 4 V141 H140" stroke="currentColor" strokeWidth={strokeWidth * 1.25} strokeLinecap="square" />
    <path d="M10 10 V134 H134" stroke="currentColor" strokeWidth={strokeWidth * 0.75} strokeOpacity="0.72" />

    {/* === PHOENIX HEAD & GRACEFUL S-NECK (facing right along bottom rail) === */}
    <g>
      {/* Head, delicate curved beak & slender S-neck */}
      <path
        d="M52 106 C62 102, 74 102, 82 95 C88 90, 92 84, 100 84 C106 84, 111 87, 116 88 L124 89 L115 92 C111 94, 105 94, 100 94 C93 95, 89 102, 82 109 C74 116, 62 119, 48 117 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 1.0}
        fill="currentColor"
        fillOpacity="0.22"
        strokeLinejoin="round"
      />
      {/* Eye */}
      <circle cx="105" cy="88" r="1.6" fill="currentColor" />
      {/* Iconic sweeping 3-strand Phoenix Crown Crest (Mào Phượng Hoàng) */}
      <path
        d="M99 84 C92 76, 82 73, 72 76 M96 84 C88 78, 79 78, 71 82 M102 84 C97 73, 88 68, 78 69"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.82}
        strokeLinecap="round"
      />
      <circle cx="71" cy="76" r="1.6" fill="currentColor" />
      <circle cx="78" cy="69" r="1.6" fill="currentColor" />
    </g>

    {/* === SPREAD FEATHERED PHOENIX WING rising up-right === */}
    <g>
      <path
        d="M66 104 C62 84, 68 62, 84 44 C78 60, 76 74, 78 88 C86 72, 96 60, 108 52 C98 68, 91 82, 86 96"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.95}
        fill="currentColor"
        fillOpacity="0.16"
        strokeLinejoin="round"
      />
      {/* Individual primary wing feather quills */}
      <path
        d="M72 96 L81 52 M76 96 L90 60 M80 96 L101 58 M69 92 L72 64"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.72}
        strokeOpacity="0.78"
        strokeLinecap="round"
      />
    </g>

    {/* === 3 LONG UNDULATING EYE-SPOTTED PHOENIX TAIL PLUMES (Đuôi Phượng Mắt Công) === */}
    <g>
      {/* Plume 1 sweeping up along left edge */}
      <path
        d="M49 112 C32 104, 22 86, 20 62 C19 44, 24 28, 30 14"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.95}
        strokeLinecap="round"
      />
      <path
        d="M30 14 C35 20, 35 28, 29 33 C23 28, 23 20, 30 14 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.8}
        fill="currentColor"
        fillOpacity="0.22"
      />
      <circle cx="29.5" cy="24" r="2.2" fill="currentColor" fillOpacity="0.65" />

      {/* Plume 2 sweeping inward mid-left */}
      <path
        d="M46 115 C32 110, 28 96, 34 78 C40 62, 46 50, 46 34"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.9}
        strokeLinecap="round"
      />
      <path
        d="M46 34 C51 40, 50 48, 44 52 C39 47, 40 39, 46 34 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.78}
        fill="currentColor"
        fillOpacity="0.2"
      />
      <circle cx="45" cy="43" r="2" fill="currentColor" fillOpacity="0.6" />

      {/* Plume 3 sweeping gracefully along bottom rail */}
      <path
        d="M52 118 C68 128, 92 128, 128 120"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.92}
        strokeLinecap="round"
      />
      <path
        d="M128 120 C123 125, 115 126, 110 121 C115 116, 123 116, 128 120 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.78}
        fill="currentColor"
        fillOpacity="0.22"
      />
      <circle cx="119" cy="120.5" r="2" fill="currentColor" fillOpacity="0.6" />

      {/* Plume feather barbs */}
      <path
        d="M22 74 L15 68 M21 56 L15 50 M33 88 L26 84 M78 125 L84 130 M98 126 L104 130"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.68}
        strokeOpacity="0.68"
        strokeLinecap="round"
      />
    </g>

    {/* Corner cloud puff anchoring bottom-left */}
    <path
      d="M16 126 C18 118, 28 116, 33 122 C39 119, 45 123, 44 129 C36 132, 24 132, 16 126 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.76}
      fill="currentColor"
      fillOpacity="0.16"
    />
  </svg>
);

/** Flaming Imperial Pearl Clasp (Ngọc Minh Châu Bốc Lửa — Center Top/Bottom of Dragon-Phoenix Frame) */
const FlamingPearlClaspSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 148 34" fill="none" aria-hidden="true" className="w-full h-full">
    {/* Flanking Lý-dynasty cloud wings */}
    <path
      d="M6 17 C20 17, 28 10, 42 12 C50 13, 54 9, 60 11 C55 15, 55 19, 60 23 C54 25, 50 21, 42 22 C28 24, 20 17, 6 17 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.85}
      fill="currentColor"
      fillOpacity="0.14"
    />
    <path
      d="M142 17 C128 17, 120 10, 106 12 C98 13, 94 9, 88 11 C93 15, 93 19, 88 23 C94 25, 98 21, 106 22 C120 24, 128 17, 142 17 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.85}
      fill="currentColor"
      fillOpacity="0.14"
    />
    {/* Rising sacred flames around the Pearl */}
    <path
      d="M74 2 C77 7, 81 8, 82 14 C85 12, 86 16, 84 21 C82 27, 78 30, 74 31 C70 30, 66 27, 64 21 C62 16, 63 12, 66 14 C67 8, 71 7, 74 2 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.9}
      fill="currentColor"
      fillOpacity="0.18"
    />
    {/* Central Radiant Pearl (Ngọc Minh Châu) with inner spiral */}
    <circle cx="74" cy="18" r="6.8" stroke="currentColor" strokeWidth={strokeWidth * 0.95} fill="currentColor" fillOpacity="0.24" />
    <path d="M74 14.5 C76.5 14.5, 77.5 17, 76 19 C74.5 21, 71.5 20, 71.5 18 C71.5 16.5, 73 16, 74 16.8" stroke="currentColor" strokeWidth={strokeWidth * 0.72} strokeLinecap="round" />
  </svg>
);

/* ========================================================================== */
/* 4. ĐÀI SEN TỨ QUÝ (REALISTIC LOTUS FLOWER + LOTUS PAD + BUDS CORNERS)      */
/* ========================================================================== */

const LotusCornerSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 136 136" fill="none" aria-hidden="true" className="w-full h-full">
    {/* Double frame rails */}
    <path d="M3 132 V3 H132" stroke="currentColor" strokeWidth={strokeWidth * 1.2} strokeLinecap="round" />
    <path d="M9 126 V9 H126" stroke="currentColor" strokeWidth={strokeWidth * 0.7} strokeOpacity="0.6" />

    {/* === REALISTIC BLOOMING LOTUS FLOWER (angled diagonally into page) === */}
    <g transform="translate(36 36) rotate(135)">
      {/* Outer spreading petals */}
      <path
        d="M0 10 C-14 6, -24 -4, -22 -14 C-14 -12, -7 -6, 0 4 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.85}
        fill="currentColor"
        fillOpacity="0.11"
      />
      <path
        d="M0 10 C14 6, 24 -4, 22 -14 C14 -12, 7 -6, 0 4 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.85}
        fill="currentColor"
        fillOpacity="0.11"
      />
      {/* Mid broad sculpted lotus petals */}
      <path
        d="M0 12 C-12 2, -16 -12, -10 -24 C-4 -18, -1 -8, 0 8 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.9}
        fill="currentColor"
        fillOpacity="0.18"
      />
      <path
        d="M0 12 C12 2, 16 -12, 10 -24 C4 -18, 1 -8, 0 8 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.9}
        fill="currentColor"
        fillOpacity="0.18"
      />
      {/* Central tall pointed heart petal */}
      <path
        d="M0 14 C-9 2, -9 -14, 0 -28 C9 -14, 9 2, 0 14 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.98}
        fill="currentColor"
        fillOpacity="0.26"
      />
      {/* Fine petal center veins */}
      <path
        d="M0 -24 V10 M-9 -19 L-2 6 M9 -19 L2 6"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.55}
        strokeOpacity="0.65"
      />
      {/* Lotus receptacle / seed-pod base */}
      <ellipse cx="0" cy="11" rx="7.5" ry="3.8" fill="currentColor" fillOpacity="0.34" stroke="currentColor" strokeWidth={strokeWidth * 0.78} />
      <circle cx="-3" cy="11" r="0.9" fill="currentColor" />
      <circle cx="0" cy="11" r="1" fill="currentColor" />
      <circle cx="3" cy="11" r="0.9" fill="currentColor" />
    </g>

    {/* === REAL RUFFLED LOTUS LEAF (Lá Sen tròn khía gân tỏa tâm) on top & left === */}
    <g>
      {/* Top Lotus Leaf */}
      <path
        d="M66 26 C64 17, 74 13, 82 15 C90 13, 98 18, 96 26 C94 33, 85 35, 78 33 C71 35, 67 31, 66 26 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.82}
        fill="currentColor"
        fillOpacity="0.14"
      />
      {/* Radiating leaf veins from central navel */}
      <circle cx="81" cy="24" r="1.4" fill="currentColor" fillOpacity="0.65" />
      <path
        d="M81 24 L70 18 M81 24 L81 15 M81 24 L92 18 M81 24 L93 27 M81 24 L70 29 M81 24 L81 33"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.55}
        strokeOpacity="0.68"
      />

      {/* Left Lotus Leaf */}
      <path
        d="M26 66 C17 64, 13 74, 15 82 C13 90, 18 98, 26 96 C33 94, 35 85, 33 78 C35 71, 31 67, 26 66 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.82}
        fill="currentColor"
        fillOpacity="0.14"
      />
      <circle cx="24" cy="81" r="1.4" fill="currentColor" fillOpacity="0.65" />
      <path
        d="M24 81 L18 70 M24 81 L15 81 M24 81 L18 92 M24 81 L27 93 M24 81 L29 70 M24 81 L33 81"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.55}
        strokeOpacity="0.68"
      />
    </g>

    {/* === CURVING LOTUS STEMS & POINTED BUDS (Búp Sen vươn dài dọc viền) === */}
    <path
      d="M52 24 C62 21, 70 24, 78 24 M95 23 C103 22, 109 20, 114 19"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.82}
      strokeLinecap="round"
    />
    <path
      d="M112 19 C118 14, 125 14, 131 19 C125 24, 118 24, 112 19 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.82}
      fill="currentColor"
      fillOpacity="0.28"
    />
    <path d="M114 19 H128" stroke="currentColor" strokeWidth={strokeWidth * 0.55} strokeOpacity="0.6" />

    <path
      d="M24 52 C21 62, 24 70, 24 78 M23 95 C22 103, 20 109, 19 114"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.82}
      strokeLinecap="round"
    />
    <path
      d="M19 112 C14 118, 14 125, 19 131 C24 125, 24 118, 19 112 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.82}
      fill="currentColor"
      fillOpacity="0.28"
    />
    <path d="M19 114 V128" stroke="currentColor" strokeWidth={strokeWidth * 0.55} strokeOpacity="0.6" />
  </svg>
);

const LotusMidClaspSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 136 28" fill="none" aria-hidden="true" className="w-full h-full">
    {/* Central blooming mini-lotus */}
    <path d="M68 3 C72 10, 72 18, 68 24 C64 18, 64 10, 68 3 Z" stroke="currentColor" strokeWidth={strokeWidth * 0.9} fill="currentColor" fillOpacity="0.28" />
    <path
      d="M68 22 C58 19, 54 12, 58 6 C63 10, 66 15, 68 22 Z M68 22 C78 19, 82 12, 78 6 C73 10, 70 15, 68 22 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.85}
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path
      d="M65 22 C54 23, 47 18, 45 13 C52 13, 59 17, 65 22 Z M71 22 C82 23, 89 18, 91 13 C84 13, 77 17, 71 22 Z"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.78}
      fill="currentColor"
      fillOpacity="0.12"
    />
    {/* Flanking curved stems & lotus buds */}
    <path d="M46 16 C36 18, 26 16, 18 14 M90 16 C100 18, 110 16, 118 14" stroke="currentColor" strokeWidth={strokeWidth * 0.8} strokeLinecap="round" />
    <path d="M18 14 C13 11, 8 11, 5 14 C8 17, 13 17, 18 14 Z" stroke="currentColor" strokeWidth={strokeWidth * 0.75} fill="currentColor" fillOpacity="0.26" />
    <path d="M118 14 C123 11, 128 11, 131 14 C128 17, 123 17, 118 14 Z" stroke="currentColor" strokeWidth={strokeWidth * 0.75} fill="currentColor" fillOpacity="0.26" />
  </svg>
);

/* ========================================================================== */
/* 5. THỦY MẶC TRÚC MAI (AUTHENTIC SEGMENTED BAMBOO & 5-PETAL HOA MAI)        */
/* ========================================================================== */

const InkBambooCornerSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 138 138" fill="none" aria-hidden="true" className="w-full h-full">
    {/* === MAIN SEGMENTED BAMBOO CULM (Thân trúc đốt phình rõ mắt trúc) === */}
    <g>
      {/* Segment 1 (bottom) */}
      <path d="M13 132 L15 98 M19 132 L21 98" stroke="currentColor" strokeWidth={strokeWidth * 1.1} strokeLinecap="round" />
      <path d="M14 130 L16 99 L20 99 L18 130 Z" fill="currentColor" fillOpacity="0.24" />
      {/* Prominent flared double-ring bamboo node (Mắt trúc) */}
      <path d="M11 97 C15 99, 20 99, 24 96 M12 94 C16 96, 20 96, 23 93" stroke="currentColor" strokeWidth={strokeWidth * 1.15} strokeLinecap="round" />

      {/* Segment 2 (middle) */}
      <path d="M15 94 L18 58 M21 94 L24 58" stroke="currentColor" strokeWidth={strokeWidth * 1.05} strokeLinecap="round" />
      <path d="M16 93 L19 59 L23 59 L20 93 Z" fill="currentColor" fillOpacity="0.22" />
      <path d="M14 57 C18 59, 23 59, 27 56 M15 54 C19 56, 23 56, 26 53" stroke="currentColor" strokeWidth={strokeWidth * 1.15} strokeLinecap="round" />

      {/* Segment 3 (upper) */}
      <path d="M18 54 L22 18 M24 54 L28 18" stroke="currentColor" strokeWidth={strokeWidth * 0.98} strokeLinecap="round" />
      <path d="M19 53 L23 19 L27 19 L23 53 Z" fill="currentColor" fillOpacity="0.2" />
      <path d="M18 17 C22 19, 27 19, 30 16" stroke="currentColor" strokeWidth={strokeWidth * 1.1} strokeLinecap="round" />
    </g>

    {/* Secondary slender bamboo stalk */}
    <g opacity="0.72">
      <path d="M31 116 L35 76 L40 32" stroke="currentColor" strokeWidth={strokeWidth * 2.1} strokeLinecap="round" />
      <path d="M28 76 C33 78, 37 78, 41 75 M33 48 C37 50, 41 50, 44 47" stroke="currentColor" strokeWidth={strokeWidth * 1.15} strokeLinecap="round" />
    </g>

    {/* Angled lateral bamboo shoots (Nhánh trúc vươn ra từ mắt đốt) */}
    <path
      d="M23 55 C44 42, 68 30, 98 20 M38 48 C58 40, 80 37, 106 38 M26 24 C42 16, 60 11, 80 10 M20 82 C34 74, 48 72, 66 74"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.85}
      strokeLinecap="round"
    />

    {/* Razor-sharp calligraphic bamboo leaves (Lá trúc chữ Nhân / Cá truyền thống) */}
    {[
      { d: 'M46 41 C58 26, 74 16, 94 11 C80 23, 64 33, 46 41 Z', op: 0.48 },
      { d: 'M56 36 C72 28, 90 25, 112 28 C94 34, 74 37, 56 36 Z', op: 0.36 },
      { d: 'M72 28 C88 16, 106 10, 128 11 C110 20, 92 26, 72 28 Z', op: 0.32 },
      { d: 'M62 40 C78 36, 96 40, 114 50 C96 49, 78 46, 62 40 Z', op: 0.38 },
      { d: 'M80 38 C96 31, 114 30, 130 35 C114 40, 96 41, 80 38 Z', op: 0.28 },
      { d: 'M32 22 C44 12, 58 6, 76 5 C62 14, 47 19, 32 22 Z', op: 0.44 },
      { d: 'M42 18 C56 15, 70 16, 86 22 C70 23, 56 22, 42 18 Z', op: 0.3 },
      { d: 'M36 74 C50 66, 66 64, 84 68 C68 74, 52 76, 36 74 Z', op: 0.36 },
      { d: 'M40 76 C52 76, 66 82, 78 92 C64 88, 51 83, 40 76 Z', op: 0.3 },
    ].map((leaf, idx) => (
      <path key={idx} d={leaf.d} fill="currentColor" fillOpacity={leaf.op} />
    ))}
  </svg>
);

const InkPlumCornerSvg: React.FC<{ strokeWidth: number }> = ({ strokeWidth }) => (
  <svg viewBox="0 0 138 138" fill="none" aria-hidden="true" className="w-full h-full">
    {/* Gnarled crooked antique Plum Tree branch (Cành Mai cổ thụ gãy khúc) */}
    <path
      d="M130 16 C112 18, 98 28, 86 26 C72 24, 62 36, 46 34 C34 33, 24 28, 12 33"
      stroke="currentColor"
      strokeWidth={strokeWidth * 2.0}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Secondary plunging twigs */}
    <path
      d="M92 27 C88 46, 98 62, 90 84 C86 94, 92 104, 86 116"
      stroke="currentColor"
      strokeWidth={strokeWidth * 1.35}
      strokeLinecap="round"
    />
    <path
      d="M62 34 C54 48, 48 56, 36 66 M92 58 C78 64, 68 72, 58 82 M108 22 C112 36, 118 48, 116 64"
      stroke="currentColor"
      strokeWidth={strokeWidth * 0.95}
      strokeLinecap="round"
    />

    {/* Authentic 5-Petal Vietnamese Hoa Mai blossoms with delicate dotted stamens (Nhụy mai) */}
    {[
      { cx: 56, cy: 36, r: 10.5 },
      { cx: 92, cy: 52, r: 9.5 },
      { cx: 38, cy: 64, r: 8 },
      { cx: 106, cy: 26, r: 8.5 },
      { cx: 70, cy: 74, r: 7.5 },
      { cx: 90, cy: 96, r: 7 },
    ].map((flower, idx) => (
      <g key={idx} transform={`translate(${flower.cx} ${flower.cy})`}>
        {[0, 72, 144, 216, 288].map((deg) => (
          <circle
            key={deg}
            cx={Math.cos(((deg - 90) * Math.PI) / 180) * (flower.r * 0.56)}
            cy={Math.sin(((deg - 90) * Math.PI) / 180) * (flower.r * 0.56)}
            r={flower.r * 0.44}
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth={strokeWidth * 0.72}
          />
        ))}
        {/* Radiating fine stamens + pollen dots */}
        {[18, 90, 162, 234, 306].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const sx = Math.cos(rad) * (flower.r * 0.42);
          const sy = Math.sin(rad) * (flower.r * 0.42);
          return (
            <g key={`st-${deg}`}>
              <line x1="0" y1="0" x2={sx} y2={sy} stroke="currentColor" strokeWidth={strokeWidth * 0.55} />
              <circle cx={sx} cy={sy} r="1.05" fill="currentColor" />
            </g>
          );
        })}
        <circle cx="0" cy="0" r={flower.r * 0.16} fill="currentColor" fillOpacity="0.72" />
      </g>
    ))}

    {/* Unopened plum buds along slender shoots */}
    {[
      [20, 31, 3.2],
      [76, 22, 2.7],
      [116, 62, 3.0],
      [86, 114, 2.8],
      [56, 82, 2.5],
      [28, 34, 2.3],
    ].map(([bx, by, br], i) => (
      <circle
        key={i}
        cx={bx}
        cy={by}
        r={br}
        fill="currentColor"
        fillOpacity="0.45"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.55}
      />
    ))}
  </svg>
);

/* ========================================================================== */
/* 6. PAGE BORDER RENDERER (ALL 7 STYLES)                                     */
/* ========================================================================== */

export interface ChroniclePageBorderProps {
  styleType: ChronicleBorderStyle;
  color: string;
  thickness: number;
  opacity: number;
}

export const ChroniclePageBorder: React.FC<ChroniclePageBorderProps> = ({
  styleType,
  color,
  thickness,
  opacity,
}) => {
  const patternId = useId().replace(/:/g, '');
  if (styleType === 'none') return null;

  const t = Math.min(1.6, Math.max(0.75, thickness));
  const op = Math.min(1, Math.max(0.15, opacity));
  const outerPx = Math.max(1, Math.round(1.65 * t * 10) / 10);
  const thinPx = Math.max(1, Math.round(1 * t * 10) / 10);

  if (styleType === 'thin-single') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-2 sm:inset-3 rounded-lg"
        style={{ border: `${thinPx}px solid ${color}`, opacity: op }}
      >
        {/* Subtle editorial book-plate corner ticks */}
        <span className="absolute -top-[1px] -left-[1px] w-3 h-3 border-t-2 border-l-2 rounded-tl-lg" style={{ borderColor: color }} />
        <span className="absolute -top-[1px] -right-[1px] w-3 h-3 border-t-2 border-r-2 rounded-tr-lg" style={{ borderColor: color }} />
        <span className="absolute -bottom-[1px] -left-[1px] w-3 h-3 border-b-2 border-l-2 rounded-bl-lg" style={{ borderColor: color }} />
        <span className="absolute -bottom-[1px] -right-[1px] w-3 h-3 border-b-2 border-r-2 rounded-br-lg" style={{ borderColor: color }} />
      </div>
    );
  }

  if (styleType === 'woodblock-notched') {
    const cornerSize = Math.round(64 * t);
    const claspW = Math.round(98 * t);
    const claspH = Math.round(21 * t);
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-2 sm:inset-3"
        style={{ color, opacity: op }}
      >
        <div className="absolute inset-[1px]" style={{ border: `${outerPx}px solid currentColor` }} />
        <div
          className="absolute inset-[7px]"
          style={{ border: `${thinPx}px solid currentColor`, opacity: 0.72 }}
        />
        <div
          className="absolute -top-[4px] left-1/2 -translate-x-1/2 hidden sm:block"
          style={{ width: claspW, height: claspH }}
        >
          <JadeChimeClaspSvg strokeWidth={1.2 * t} />
        </div>
        <div
          className="absolute -bottom-[4px] left-1/2 -translate-x-1/2 -scale-y-100 hidden sm:block"
          style={{ width: claspW, height: claspH }}
        >
          <JadeChimeClaspSvg strokeWidth={1.2 * t} />
        </div>
        <div className="absolute top-0 left-0" style={{ width: cornerSize, height: cornerSize }}>
          <ClassicWoodblockCornerSvg strokeWidth={1.3 * t} />
        </div>
        <div className="absolute top-0 right-0 -scale-x-100" style={{ width: cornerSize, height: cornerSize }}>
          <ClassicWoodblockCornerSvg strokeWidth={1.3 * t} />
        </div>
        <div className="absolute bottom-0 left-0 -scale-y-100" style={{ width: cornerSize, height: cornerSize }}>
          <ClassicWoodblockCornerSvg strokeWidth={1.3 * t} />
        </div>
        <div
          className="absolute bottom-0 right-0 -scale-x-100 -scale-y-100"
          style={{ width: cornerSize, height: cornerSize }}
        >
          <ClassicWoodblockCornerSvg strokeWidth={1.3 * t} />
        </div>
      </div>
    );
  }

  if (styleType === 'meander-seal') {
    const cornerSize = Math.round(70 * t);
    const band = Math.round(10 * t);
    const insetSpan = Math.round(cornerSize * 0.88);
    const claspW = Math.round(108 * t);
    const claspH = Math.round(22 * t);
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-2 sm:inset-3"
        style={{ color, opacity: op }}
      >
        <div className="absolute inset-[1px]" style={{ border: `${outerPx}px solid currentColor` }} />
        <div
          className="absolute"
          style={{
            inset: `${band + 5}px`,
            border: `${thinPx}px solid currentColor`,
            opacity: 0.78,
          }}
        />
        {/* Repeating Hồi Văn strips on ALL 4 SIDES (Top, Bottom, Left, Right) */}
        <svg className="sr-only" width="0" height="0">
          <defs>
            <pattern id={`fret-h-${patternId}`} width="24" height="12" patternUnits="userSpaceOnUse">
              <path
                d="M0 10 H18 V2 H6 V7 H13 V5 H10 M18 10 H24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeOpacity="0.68"
              />
            </pattern>
            <pattern id={`fret-v-${patternId}`} width="12" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M10 0 V18 H2 V6 H7 V13 H5 V10 M10 18 V24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeOpacity="0.68"
              />
            </pattern>
          </defs>
        </svg>

        {/* Top & Bottom horizontal Hồi Văn bands */}
        <svg
          className="absolute top-[3px]"
          style={{ left: insetSpan, width: `calc(100% - ${insetSpan * 2}px)`, height: band }}
          preserveAspectRatio="none"
        >
          <rect width="100%" height="100%" fill={`url(#fret-h-${patternId})`} />
        </svg>
        <svg
          className="absolute bottom-[3px] -scale-y-100"
          style={{ left: insetSpan, width: `calc(100% - ${insetSpan * 2}px)`, height: band }}
          preserveAspectRatio="none"
        >
          <rect width="100%" height="100%" fill={`url(#fret-h-${patternId})`} />
        </svg>

        {/* Left & Right vertical Hồi Văn bands */}
        <svg
          className="absolute left-[3px]"
          style={{ top: insetSpan, height: `calc(100% - ${insetSpan * 2}px)`, width: band }}
          preserveAspectRatio="none"
        >
          <rect width="100%" height="100%" fill={`url(#fret-v-${patternId})`} />
        </svg>
        <svg
          className="absolute right-[3px] -scale-x-100"
          style={{ top: insetSpan, height: `calc(100% - ${insetSpan * 2}px)`, width: band }}
          preserveAspectRatio="none"
        >
          <rect width="100%" height="100%" fill={`url(#fret-v-${patternId})`} />
        </svg>

        {/* Center Ngọc Khánh clasps on top & bottom */}
        <div
          className="absolute -top-[4px] left-1/2 -translate-x-1/2 hidden sm:block"
          style={{ width: claspW, height: claspH }}
        >
          <JadeChimeClaspSvg strokeWidth={1.25 * t} />
        </div>
        <div
          className="absolute -bottom-[4px] left-1/2 -translate-x-1/2 -scale-y-100 hidden sm:block"
          style={{ width: claspW, height: claspH }}
        >
          <JadeChimeClaspSvg strokeWidth={1.25 * t} />
        </div>

        {/* 4 Deep Hồi Văn Corner Blocks */}
        <div className="absolute top-0 left-0" style={{ width: cornerSize, height: cornerSize }}>
          <MeanderCornerBlockSvg strokeWidth={1.35 * t} />
        </div>
        <div className="absolute top-0 right-0 -scale-x-100" style={{ width: cornerSize, height: cornerSize }}>
          <MeanderCornerBlockSvg strokeWidth={1.35 * t} />
        </div>
        <div className="absolute bottom-0 left-0 -scale-y-100" style={{ width: cornerSize, height: cornerSize }}>
          <MeanderCornerBlockSvg strokeWidth={1.35 * t} />
        </div>
        <div
          className="absolute bottom-0 right-0 -scale-x-100 -scale-y-100"
          style={{ width: cornerSize, height: cornerSize }}
        >
          <MeanderCornerBlockSvg strokeWidth={1.35 * t} />
        </div>
      </div>
    );
  }

  if (styleType === 'dragon-phoenix') {
    const cornerSize = Math.round(92 * t);
    const claspW = Math.round(126 * t);
    const claspH = Math.round(28 * t);
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-2 sm:inset-3"
        style={{ color, opacity: op }}
      >
        <div className="absolute inset-[2px]" style={{ border: `${outerPx}px solid currentColor` }} />
        <div
          className="absolute inset-[9px]"
          style={{ border: `${thinPx}px solid currentColor`, opacity: 0.7 }}
        />

        {/* Top Center: Flaming Pearl flanked by Twin Dragons (Lưỡng Long chầu Nguyệt) */}
        <div
          className="absolute -top-[5px] left-1/2 -translate-x-1/2 hidden sm:block"
          style={{ width: claspW, height: claspH }}
        >
          <FlamingPearlClaspSvg strokeWidth={1.25 * t} />
        </div>
        {/* Bottom Center: Flaming Pearl flanked by Twin Phoenixes (Song Phượng chầu Nhật) */}
        <div
          className="absolute -bottom-[5px] left-1/2 -translate-x-1/2 -scale-y-100 hidden sm:block"
          style={{ width: claspW, height: claspH }}
        >
          <FlamingPearlClaspSvg strokeWidth={1.25 * t} />
        </div>

        {/* Top-Left & Top-Right: Imperial Dragons facing the center Pearl */}
        <div className="absolute top-0 left-0" style={{ width: cornerSize, height: cornerSize }}>
          <ImperialDragonCornerSvg strokeWidth={1.25 * t} />
        </div>
        <div className="absolute top-0 right-0 -scale-x-100" style={{ width: cornerSize, height: cornerSize }}>
          <ImperialDragonCornerSvg strokeWidth={1.25 * t} />
        </div>

        {/* Bottom-Left & Bottom-Right: Imperial Phoenixes facing the center Pearl */}
        <div className="absolute bottom-0 left-0" style={{ width: cornerSize, height: cornerSize }}>
          <ImperialPhoenixCornerSvg strokeWidth={1.25 * t} />
        </div>
        <div className="absolute bottom-0 right-0 -scale-x-100" style={{ width: cornerSize, height: cornerSize }}>
          <ImperialPhoenixCornerSvg strokeWidth={1.25 * t} />
        </div>
      </div>
    );
  }

  if (styleType === 'lotus-four-seasons') {
    const cornerSize = Math.round(86 * t);
    const claspW = Math.round(114 * t);
    const claspH = Math.round(24 * t);
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-2 sm:inset-3"
        style={{ color, opacity: op }}
      >
        <div
          className="absolute inset-[2px] rounded-[4px]"
          style={{ border: `${outerPx}px solid currentColor` }}
        />
        <div
          className="absolute inset-[8px] rounded-[2px]"
          style={{ border: `${thinPx}px dashed currentColor`, opacity: 0.56 }}
        />
        <div
          className="absolute -top-[4px] left-1/2 -translate-x-1/2 hidden sm:block"
          style={{ width: claspW, height: claspH }}
        >
          <LotusMidClaspSvg strokeWidth={1.25 * t} />
        </div>
        <div
          className="absolute -bottom-[4px] left-1/2 -translate-x-1/2 -scale-y-100 hidden sm:block"
          style={{ width: claspW, height: claspH }}
        >
          <LotusMidClaspSvg strokeWidth={1.25 * t} />
        </div>
        <div className="absolute top-0 left-0" style={{ width: cornerSize, height: cornerSize }}>
          <LotusCornerSvg strokeWidth={1.25 * t} />
        </div>
        <div className="absolute top-0 right-0 -scale-x-100" style={{ width: cornerSize, height: cornerSize }}>
          <LotusCornerSvg strokeWidth={1.25 * t} />
        </div>
        <div className="absolute bottom-0 left-0 -scale-y-100" style={{ width: cornerSize, height: cornerSize }}>
          <LotusCornerSvg strokeWidth={1.25 * t} />
        </div>
        <div
          className="absolute bottom-0 right-0 -scale-x-100 -scale-y-100"
          style={{ width: cornerSize, height: cornerSize }}
        >
          <LotusCornerSvg strokeWidth={1.25 * t} />
        </div>
      </div>
    );
  }

  // 'ink-bamboo' — Segmented Ink Bamboo (TL & BR) + 5-Petal Hoa Mai Plum Branch (TR & BL)
  const inkCornerSize = Math.round(94 * t);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-2 sm:inset-3"
      style={{ color, opacity: op }}
    >
      <div
        className="absolute inset-[3px] rounded-[2px]"
        style={{ border: `${thinPx}px solid currentColor`, opacity: 0.6 }}
      />
      <div
        className="absolute inset-[8px] rounded-[2px]"
        style={{ border: `${Math.max(0.8, thinPx * 0.75)}px solid currentColor`, opacity: 0.25 }}
      />
      <div className="absolute top-0 left-0" style={{ width: inkCornerSize, height: inkCornerSize }}>
        <InkBambooCornerSvg strokeWidth={1.2 * t} />
      </div>
      <div
        className="absolute top-0 right-0"
        style={{ width: Math.round(inkCornerSize * 0.96), height: Math.round(inkCornerSize * 0.96) }}
      >
        <InkPlumCornerSvg strokeWidth={1.2 * t} />
      </div>
      <div
        className="absolute bottom-0 left-0 -scale-x-100 -scale-y-100"
        style={{ width: Math.round(inkCornerSize * 0.96), height: Math.round(inkCornerSize * 0.96) }}
      >
        <InkPlumCornerSvg strokeWidth={1.2 * t} />
      </div>
      <div
        className="absolute bottom-0 right-0 -scale-x-100 -scale-y-100"
        style={{ width: inkCornerSize, height: inkCornerSize }}
      >
        <InkBambooCornerSvg strokeWidth={1.2 * t} />
      </div>
    </div>
  );
};

/* ========================================================================== */
/* 7. ADAPTIVE CHAPTER DIVIDER (HARMONIZES WITH SELECTED BORDER STYLE)        */
/* ========================================================================== */

export const ChronicleThemedDivider: React.FC<{
  borderStyle: ChronicleBorderStyle;
  accentColor: string;
  primaryColor: string;
  className?: string;
}> = ({ borderStyle, accentColor, primaryColor, className = '' }) => {
  if (borderStyle === 'none' || borderStyle === 'thin-single') {
    return (
      <div
        aria-hidden="true"
        className={`flex items-center justify-center gap-3 select-none ${className}`}
        style={{ color: accentColor }}
      >
        <span className="h-px flex-1 bg-current opacity-30" />
        <span className="w-1.5 h-1.5 rotate-45 bg-current opacity-70" />
        <span className="h-px flex-1 bg-current opacity-30" />
      </div>
    );
  }

  if (borderStyle === 'meander-seal' || borderStyle === 'woodblock-notched') {
    return (
      <div
        aria-hidden="true"
        className={`flex items-center justify-center gap-3 select-none ${className}`}
        style={{ color: accentColor }}
      >
        <span className="h-px flex-1 bg-current opacity-40" />
        <div className="w-24 h-5 shrink-0">
          <JadeChimeClaspSvg strokeWidth={1.25} />
        </div>
        <span className="h-px flex-1 bg-current opacity-40" />
      </div>
    );
  }

  if (borderStyle === 'ink-bamboo-plum') {
    return (
      <div
        aria-hidden="true"
        className={`flex items-center justify-center gap-3 select-none ${className}`}
        style={{ color: accentColor }}
      >
        <span className="h-px flex-1 bg-current opacity-35" />
        <svg viewBox="0 0 108 24" className="w-24 h-5 shrink-0" fill="none">
          <path d="M8 14 C36 10, 72 10, 100 14" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <path d="M26 11 C34 4, 44 2, 54 5 C45 9, 36 11, 26 11 Z" fill="currentColor" fillOpacity="0.38" />
          <path d="M58 12 C67 16, 78 17, 90 14 C79 11, 68 10, 58 12 Z" fill="currentColor" fillOpacity="0.3" />
          {/* Tiny 5-petal Hoa Mai bloom in center */}
          <g transform="translate(54 11)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <circle
                key={deg}
                cx={Math.cos((deg * Math.PI) / 180) * 3.1}
                cy={Math.sin((deg * Math.PI) / 180) * 3.1}
                r="2.1"
                fill={primaryColor}
                fillOpacity="0.32"
                stroke={primaryColor}
                strokeWidth="0.7"
              />
            ))}
            <circle cx="0" cy="0" r="1.2" fill={primaryColor} />
          </g>
        </svg>
        <span className="h-px flex-1 bg-current opacity-35" />
      </div>
    );
  }

  if (borderStyle === 'dragon-phoenix') {
    return (
      <div
        aria-hidden="true"
        className={`flex items-center justify-center gap-3 select-none ${className}`}
        style={{ color: accentColor }}
      >
        <span className="h-px flex-1 bg-current opacity-45" />
        <div className="w-28 h-6 shrink-0">
          <FlamingPearlClaspSvg strokeWidth={1.2} />
        </div>
        <span className="h-px flex-1 bg-current opacity-45" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center gap-3 select-none ${className}`}
      style={{ color: accentColor }}
    >
      <span className="h-px flex-1 bg-current opacity-40" />
      <div className="w-24 h-5 shrink-0">
        <LotusMidClaspSvg strokeWidth={1.25} />
      </div>
      <span className="h-px flex-1 bg-current opacity-40" />
    </div>
  );
};
