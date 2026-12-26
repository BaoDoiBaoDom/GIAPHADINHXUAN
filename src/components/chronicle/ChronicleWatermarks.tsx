import React from 'react';
import type { ChronicleWatermarkType } from '../../types/chronicleTheme';

/**
 * Museum-Grade Vietnamese Heritage Center Watermarks (100% Inline SVG).
 * Every motif is drafted closely after authentic Vietnamese cultural prototypes
 * so readers immediately recognize the emblem even at delicate archival opacities (6%–20%):
 *  1. Trống đồng Đông Sơn (nguyên mẫu Trống Ngọc Lũ)
 *  2. Đài Sen Việt Nam nở chính diện trên sóng nước (Hoa Sen + Lá Sen + Búp Sen)
 *  3. Song Hạc Chầu Nhật · Tùng Hạc Diên Niên (Hạc tiên giải phẫu chi tiết + Tùng + Mây)
 *  4. Viên Thọ Cổ Ngũ Phúc (Chữ Thọ tròn 壽 + 5 con Dơi Ngũ Phúc)
 *  5. Vân Mây Đao Lửa thời Lý – Trần (Đầu mây Như Ý + Đuôi đao lửa + Ngọc Minh Châu)
 *  6. Rừng Trúc Quân Tử & Thái Hồ Thạch (Thân trúc đốt rõ + Lá trúc chữ Nhân/Cá + Đá cổ)
 *  7. Tranh Sơn Thủy Hữu Tình (Núi đá vôi + Thác nước + Đình mái đao cong + Tùng + Thuyền nan Nón lá)
 */

/* ========================================================================== */
/* 1. TRỐNG ĐỒNG ĐÔNG SƠN (NGUYÊN MẪU TRỐNG NGỌC LŨ)                         */
/* ========================================================================== */

const DongSonWatermarkSvg: React.FC = () => {
  const rays = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);
  const outerComb = Array.from({ length: 84 }, (_, i) => (i * 360) / 84);
  const innerComb = Array.from({ length: 60 }, (_, i) => (i * 360) / 60);
  const tangentCircles = Array.from({ length: 32 }, (_, i) => (i * 360) / 32);
  const sawTeeth = Array.from({ length: 42 }, (_, i) => (i * 360) / 42);
  const birds = Array.from({ length: 8 }, (_, i) => (i * 360) / 8);

  return (
    <svg viewBox="0 0 460 460" fill="none" className="w-full h-full">
      {/* Concentric structural bronze tympanum rings */}
      <circle cx="230" cy="230" r="224" stroke="currentColor" strokeWidth="2.8" />
      <circle cx="230" cy="230" r="216" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="230" cy="230" r="204" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="230" cy="230" r="190" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="230" cy="230" r="138" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="230" cy="230" r="124" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="230" cy="230" r="106" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="230" cy="230" r="94" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="230" cy="230" r="46" stroke="currentColor" strokeWidth="1.8" />

      {/* Outer Band 1: Fine Bronze Comb-Teeth (Vạch răng lược ngoài) */}
      {outerComb.map((deg) => (
        <line
          key={`oc-${deg}`}
          x1="230"
          y1="15"
          x2="230"
          y2="25"
          stroke="currentColor"
          strokeWidth="1.15"
          transform={`rotate(${deg} 230 230)`}
        />
      ))}

      {/* Outer Band 2: Sawtooth triangles (Hoa văn răng cưa Đông Sơn) */}
      {sawTeeth.map((deg) => (
        <polygon
          key={`saw-${deg}`}
          points="230,27 224,39 236,39"
          stroke="currentColor"
          strokeWidth="0.95"
          fill="currentColor"
          fillOpacity="0.16"
          transform={`rotate(${deg} 230 230)`}
        />
      ))}

      {/* Signature Band 3: 8 Iconic Ngọc Lũ Flying Chim Lạc (Counter-clockwise) */}
      {birds.map((deg) => (
        <g key={`lac-${deg}`} transform={`rotate(${deg} 230 230)`}>
          {/* Long pointed straight Đông Sơn Lạc bird beak */}
          <path
            d="M174 62 L195 60 L195 65 Z"
            fill="currentColor"
            fillOpacity="0.45"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Head, eye, and sweeping head crest (Mào chim Lạc) */}
          <circle cx="200" cy="61" r="4.2" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="199" cy="60.5" r="1.1" fill="currentColor" />
          <path
            d="M201 57 C205 50, 213 48, 222 51 M203 58 C208 53, 214 52, 219 54"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          {/* Arched neck & streamlined geometric torso */}
          <path
            d="M203 63 C211 66, 220 65, 232 61 C242 58, 252 60, 260 66 C248 69, 236 72, 224 72 C214 72, 206 69, 201 65 Z"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          {/* Outstretched upper geometric wing with parallel feather lines */}
          <path
            d="M222 63 C224 51, 236 44, 252 46 C244 52, 239 58, 236 63 Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <path
            d="M229 59 L240 48 M233 61 L246 48"
            stroke="currentColor"
            strokeWidth="0.9"
            strokeOpacity="0.75"
          />
          {/* Lower sweeping wing */}
          <path
            d="M225 71 C231 79, 241 84, 253 82 C244 77, 238 74, 234 71 Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.15"
          />
          {/* Long forked tail plume */}
          <path
            d="M256 64 L282 59 L268 67 L280 73 L256 68"
            fill="currentColor"
            fillOpacity="0.25"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Slender dangling Lạc bird legs */}
          <path
            d="M219 72 L212 83 L206 83 M225 72 L220 84 L214 85"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
        </g>
      ))}

      {/* Band 4: Authentic Đông Sơn Concentric Dotted Tangent-Circles (Vòng tròn tiếp tuyến) */}
      {tangentCircles.map((deg) => (
        <g key={`tc-${deg}`} transform={`rotate(${deg} 230 230)`}>
          <circle cx="230" cy="115" r="5.2" stroke="currentColor" strokeWidth="1.05" fill="currentColor" fillOpacity="0.08" />
          <circle cx="230" cy="115" r="1.8" fill="currentColor" fillOpacity="0.6" />
          <line x1="235" y1="112" x2="245" y2="118" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.65" />
        </g>
      ))}

      {/* Band 5: Inner fine comb teeth */}
      {innerComb.map((deg) => (
        <line
          key={`ic-${deg}`}
          x1="230"
          y1="125"
          x2="230"
          y2="135"
          stroke="currentColor"
          strokeWidth="1"
          transform={`rotate(${deg} 230 230)`}
        />
      ))}

      {/* Central Iconic 14-Ray Đông Sơn Sunburst Star & Peacock-Eye Chevrons */}
      {rays.map((deg) => (
        <g key={`ray-${deg}`} transform={`rotate(${deg} 230 230)`}>
          <polygon
            points="230,138 221,186 239,186"
            fill="currentColor"
            fillOpacity="0.38"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <line x1="230" y1="141" x2="230" y2="184" stroke="currentColor" strokeWidth="0.95" />
          {/* Nested Peacock-Eye V-Chevrons (Hoa văn lông công giữa các tia mặt trời) */}
          <g transform="rotate(12.857 230 230)">
            <path
              d="M223 144 L230 172 L237 144 M225.5 148 L230 164 L234.5 148 M227.5 152 L230 158 L232.5 152"
              stroke="currentColor"
              strokeWidth="0.9"
              strokeOpacity="0.85"
            />
            <circle cx="230" cy="142" r="1.6" fill="currentColor" fillOpacity="0.65" />
          </g>
        </g>
      ))}

      {/* Raised central Sun Boss (Tâm Mặt Trời nổi) */}
      <circle cx="230" cy="230" r="36" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="230" cy="230" r="26" stroke="currentColor" strokeWidth="1.15" strokeDasharray="3 3" />
      <circle cx="230" cy="230" r="14" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="230" cy="230" r="5" fill="currentColor" fillOpacity="0.55" />
    </svg>
  );
};

/* ========================================================================== */
/* 2. ĐÀI SEN VIỆT NAM NỞ CHÍNH DIỆN TRÊN SÓNG NƯỚC (LOTUS PROTOTYPE)         */
/* ========================================================================== */

const LotusWatermarkSvg: React.FC = () => (
  <svg viewBox="0 0 460 440" fill="none" className="w-full h-full">
    {/* Subtle halo arch framing the sacred lotus */}
    <circle cx="230" cy="200" r="176" stroke="currentColor" strokeWidth="1.1" strokeDasharray="5 6" strokeOpacity="0.45" />

    {/* === LARGE RUFFLED ROUND LOTUS LEAVES (LÁ SEN TRÒN KHÍA GÂN TỎA TÂM) === */}
    {/* Left large lotus leaf */}
    <g>
      <path
        d="M52 248 C44 218, 66 196, 94 202 C112 190, 146 196, 158 218 C174 232, 166 266, 142 276 C122 288, 86 286, 68 272 C56 268, 48 258, 52 248 Z"
        fill="currentColor"
        fillOpacity="0.13"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      {/* Leaf navel & 9 radiating veins */}
      <circle cx="110" cy="242" r="3.5" fill="currentColor" fillOpacity="0.45" />
      <path
        d="M110 242 L58 242 M110 242 L68 214 M110 242 L96 202 M110 242 L134 204 M110 242 L156 226 M110 242 L156 258 M110 242 L130 278 M110 242 L88 278 M110 242 L66 266"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeOpacity="0.65"
      />
      {/* Curving leaf stem */}
      <path d="M112 278 C126 312, 156 344, 186 368" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </g>

    {/* Right large lotus leaf */}
    <g>
      <path
        d="M408 248 C416 218, 394 196, 366 202 C348 190, 314 196, 302 218 C286 232, 294 266, 318 276 C338 288, 374 286, 392 272 C404 268, 412 258, 408 248 Z"
        fill="currentColor"
        fillOpacity="0.13"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <circle cx="350" cy="242" r="3.5" fill="currentColor" fillOpacity="0.45" />
      <path
        d="M350 242 L402 242 M350 242 L392 214 M350 242 L364 202 M350 242 L326 204 M350 242 L304 226 M350 242 L304 258 M350 242 L330 278 M350 242 L372 278 M350 242 L394 266"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeOpacity="0.65"
      />
      <path d="M348 278 C334 312, 304 344, 274 368" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </g>

    {/* === TWO GRACEFUL RISING LOTUS BUDS (BÚP SEN VƯƠN CAO HAI BÊN) === */}
    {/* Left tall Lotus Bud */}
    <g>
      <path d="M116 164 C122 232, 158 308, 204 366" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <g transform="translate(114 134) rotate(-14)">
        <path
          d="M0 -34 C14 -16, 18 8, 0 30 C-18 8, -14 -16, 0 -34 Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path d="M0 -30 C7 -14, 8 6, 0 26 M0 -30 C-7 -14, -8 6, 0 26" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.65" />
        {/* Calyx petals at bud base */}
        <path d="M-8 24 C-14 28, -16 32, -10 34 M8 24 C14 28, 16 32, 10 34" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </g>
    </g>

    {/* Right tall Lotus Bud */}
    <g>
      <path d="M344 164 C338 232, 302 308, 256 366" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <g transform="translate(346 134) rotate(14)">
        <path
          d="M0 -34 C14 -16, 18 8, 0 30 C-18 8, -14 -16, 0 -34 Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path d="M0 -30 C7 -14, 8 6, 0 26 M0 -30 C-7 -14, -8 6, 0 26" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.65" />
        <path d="M-8 24 C-14 28, -16 32, -10 34 M8 24 C14 28, 16 32, 10 34" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </g>
    </g>

    {/* === CENTRAL MAIN STEM (Cuống sen chính có gai nhỏ đặc trưng) === */}
    <path d="M230 286 V374" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    <path d="M226 306 L223 305 M234 322 L237 321 M226 338 L223 337 M234 354 L237 353" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />

    {/* === HERO 3-TIER BLOOMING VIETNAMESE LOTUS (HOA SEN NỞ RỘ CHÍNH DIỆN) === */}
    {/* Back Upper Crown Petals */}
    <path
      d="M230 56 C252 94, 256 146, 230 198 C204 146, 208 94, 230 56 Z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path
      d="M174 80 C206 108, 224 156, 224 214 C188 182, 166 128, 174 80 Z"
      fill="currentColor"
      fillOpacity="0.15"
      stroke="currentColor"
      strokeWidth="1.55"
    />
    <path
      d="M286 80 C254 108, 236 156, 236 214 C272 182, 294 128, 286 80 Z"
      fill="currentColor"
      fillOpacity="0.15"
      stroke="currentColor"
      strokeWidth="1.55"
    />

    {/* Central Lotus Seed Pod / Receptacle (Gương sen & Hạt sen nổi bật) */}
    <g>
      <ellipse cx="230" cy="176" rx="34" ry="18" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.6" />
      <path d="M196 176 C204 206, 218 220, 230 222 C242 220, 256 206, 264 176" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.4" />
      {/* 7 clearly defined lotus seeds */}
      {[
        [230, 175],
        [214, 173],
        [246, 173],
        [221, 182],
        [239, 182],
        [221, 167],
        [239, 167],
      ].map(([sx, sy], idx) => (
        <ellipse
          key={idx}
          cx={sx}
          cy={sy}
          rx="4.2"
          ry="2.6"
          fill="currentColor"
          fillOpacity="0.52"
          stroke="currentColor"
          strokeWidth="0.9"
        />
      ))}
    </g>

    {/* Mid Spreading Veined Petals (Left & Right) */}
    <path
      d="M114 150 C158 158, 198 194, 218 258 C166 248, 128 206, 114 150 Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path
      d="M346 150 C302 158, 262 194, 242 258 C294 248, 332 206, 346 150 Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path d="M126 164 L208 248 M334 164 L252 248" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.65" />

    {/* Outer Low Spreading Petals */}
    <path
      d="M90 226 C134 216, 178 232, 214 274 C166 286, 118 268, 90 226 Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M370 226 C326 216, 282 232, 246 274 C294 286, 342 268, 370 226 Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.5"
    />

    {/* Front Inner Cupped Petals cradling the Seed Pod */}
    <path
      d="M168 182 C196 196, 214 228, 224 280 C186 266, 166 226, 168 182 Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.65"
    />
    <path
      d="M292 182 C264 196, 246 228, 236 280 C274 266, 294 226, 292 182 Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.65"
    />
    <path d="M178 196 L218 268 M282 196 L242 268" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.6" />

    {/* Front Center Heart Petal (Cánh sen chính diện nổi rõ) */}
    <path
      d="M230 166 C256 198, 260 248, 230 292 C200 248, 204 198, 230 166 Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path
      d="M230 176 V282 M230 206 C239 220, 242 238, 238 258 M230 206 C221 220, 218 238, 222 258"
      stroke="currentColor"
      strokeWidth="0.9"
      strokeOpacity="0.68"
    />

    {/* === STYLIZED CONCENTRIC WATER RIPPLES AT BASE (SÓNG NƯỚC ĐẦM SEN) === */}
    <path
      d="M72 372 C130 358, 180 384, 230 374 C280 364, 330 384, 388 372"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M112 392 C164 382, 206 402, 256 392 C298 384, 332 398, 358 392"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeOpacity="0.72"
    />
    <path
      d="M158 410 C196 404, 236 416, 298 408"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeOpacity="0.52"
    />
  </svg>
);

/* ========================================================================== */
/* 3. SONG HẠC CHẦU NHẬT · TÙNG HẠC DIÊN NIÊN (REALISTIC IMPERIAL CRANES)     */
/* ========================================================================== */

/** Reusable anatomically detailed Red-Crowned Crane (Hạc Tiên) facing right */
const RealisticSoaringCrane: React.FC = () => (
  <g>
    {/* Far Swept-Up Wing with scalloped primary feathers */}
    <path
      d="M188 148 C176 106, 152 72, 108 50 C118 68, 126 84, 130 100 C138 118, 152 138, 170 156 Z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {/* Individual primary feather quills on far wing */}
    <path
      d="M118 59 L164 148 M128 69 L172 148 M140 82 L178 148 M152 98 L183 148 M120 76 L154 144"
      stroke="currentColor"
      strokeWidth="0.95"
      strokeOpacity="0.72"
    />

    {/* Graceful Crane Body, Slender S-Neck, Crowned Head & Straight Pointed Beak */}
    <path
      d="M122 184 C146 168, 178 156, 212 152 C238 149, 260 154, 278 142 C294 131, 304 114, 316 108 C324 104, 333 105, 340 108 L368 106 L341 114 C333 118, 326 118, 320 120 C310 126, 300 144, 282 158 C260 174, 228 180, 194 186 C168 190, 144 192, 122 184 Z"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Iconic Red-Crowned Crane head patch & eye */}
    <path d="M320 106 C326 103, 333 104, 337 107" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    <circle cx="333" cy="110" r="1.9" fill="currentColor" />
    {/* Dark throat band characteristic of Red-Crowned Crane */}
    <path d="M324 116 C314 123, 306 135, 296 144" stroke="currentColor" strokeWidth="2.2" strokeOpacity="0.45" strokeLinecap="round" />

    {/* Near Broad Sweeping Wing with layered feather scallops */}
    <path
      d="M222 154 C218 112, 198 70, 162 42 C176 58, 186 76, 194 94 C180 86, 168 82, 154 80 C172 96, 184 114, 192 132 C202 146, 212 156, 226 162 Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinejoin="round"
    />
    {/* Layered covert & flight feathers on near wing */}
    <path
      d="M174 55 L212 152 M186 68 L218 152 M198 84 L222 152 M168 92 L206 150 M180 110 L210 154"
      stroke="currentColor"
      strokeWidth="1"
      strokeOpacity="0.76"
    />

    {/* Fluffy Curled Crane Tail Bustle (Lông đuôi xù đặc trưng của Hạc) */}
    <path
      d="M132 178 C110 172, 86 178, 66 194 C86 192, 102 190, 118 188 C98 196, 82 208, 72 222 C96 212, 116 202, 138 192 C118 206, 104 218, 96 232 C116 220, 134 206, 150 192 Z"
      fill="currentColor"
      fillOpacity="0.32"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />

    {/* Two Long Slender Trailing Crane Legs & Dainty Toes */}
    <path
      d="M168 186 L112 218 L92 226 M98 224 L90 232 M98 224 L86 222"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M178 186 L124 226 L104 236 M110 233 L103 242 M110 233 L98 232"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </g>
);

const CraneWatermarkSvg: React.FC = () => (
  <svg viewBox="0 0 460 440" fill="none" className="w-full h-full">
    {/* Radiant Rising Ceremonial Sun Halo (Thái Dương) */}
    <circle cx="230" cy="192" r="168" stroke="currentColor" strokeWidth="1.3" strokeDasharray="5 6" strokeOpacity="0.6" />
    <circle cx="230" cy="192" r="126" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="230" cy="192" r="78" stroke="currentColor" strokeWidth="0.95" strokeOpacity="0.4" />

    {/* Hero Upper Crane soaring across the Sun */}
    <g transform="translate(26 12) scale(1.06)">
      <RealisticSoaringCrane />
    </g>

    {/* Companion Lower Crane gliding gracefully opposite (Mirrored) */}
    <g transform="translate(432 146) scale(-0.78, 0.78)">
      <RealisticSoaringCrane />
    </g>

    {/* Sweeping Ancient Pine Bough (Cành Tùng Diên Niên) at bottom-left */}
    <g>
      <path
        d="M24 374 C66 362, 108 358, 152 346 C174 340, 194 344, 212 338"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path d="M98 358 C114 340, 130 330, 148 326" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      {/* Authentic fan-shaped Pine-Needle Clusters (Tán lá Tùng hình quạt) */}
      {[
        [152, 326, 26],
        [206, 336, 24],
        [94, 344, 22],
        [52, 358, 22],
      ].map(([px, py, r], i) => (
        <g key={i} transform={`translate(${px} ${py})`}>
          {[-72, -54, -36, -18, 0, 18, 36, 54, 72].map((deg) => {
            const rad = ((deg - 90) * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1="0"
                y1="0"
                x2={Math.cos(rad) * r}
                y2={Math.sin(rad) * r}
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            );
          })}
          <path
            d={`M${-r} 0 A${r} ${r * 0.72} 0 0 1 ${r} 0 Z`}
            fill="currentColor"
            fillOpacity="0.16"
          />
        </g>
      ))}
    </g>

    {/* Traditional Auspicious Cloud Bank below (Mây lành) */}
    <path
      d="M174 378 C196 358, 228 360, 248 376 C272 356, 310 358, 334 376 C358 362, 390 366, 418 378 C394 392, 362 390, 336 386 C306 396, 272 394, 246 386 C220 394, 192 390, 174 378 Z"
      fill="currentColor"
      fillOpacity="0.15"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M206 404 C252 394, 298 412, 346 400 C372 394, 392 400, 410 398"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </svg>
);

/* ========================================================================== */
/* 4. VIÊN THỌ CỔ NGŨ PHÚC (AUTHENTIC ROUND CHỮ THỌ 壽 + 5 BATS NGŨ PHÚC)    */
/* ========================================================================== */

const ThoCharacterWatermarkSvg: React.FC = () => {
  const outerBeads = Array.from({ length: 45 }, (_, i) => (i * 360) / 45);
  // 5 Auspicious Bats (Ngũ Phúc Lâm Môn) evenly spaced every 72°
  const fiveBats = [0, 72, 144, 216, 288];

  return (
    <svg viewBox="0 0 460 460" fill="none" className="w-full h-full">
      {/* Outer Ceremonial Medallion Rings */}
      <circle cx="230" cy="230" r="222" stroke="currentColor" strokeWidth="3.2" />
      <circle cx="230" cy="230" r="212" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="230" cy="230" r="164" stroke="currentColor" strokeWidth="4.2" />
      <circle cx="230" cy="230" r="154" stroke="currentColor" strokeWidth="1.5" />

      {/* Fine pearl bead ring */}
      {outerBeads.map((deg) => (
        <circle
          key={deg}
          cx="230"
          cy="24"
          r="2.1"
          fill="currentColor"
          fillOpacity="0.45"
          transform={`rotate(${deg} 230 230)`}
        />
      ))}

      {/* 5 Unmistakable Stylized Vietnamese Bats (Ngũ Phúc — 5 con dơi xòe cánh đối xứng) */}
      {fiveBats.map((deg) => (
        <g key={`bat-${deg}`} transform={`rotate(${deg} 230 230)`}>
          {/* Bat head & pointed ears */}
          <path
            d="M225 46 L226 39 L230 43 L234 39 L235 46 C234 50, 226 50, 225 46 Z"
            fill="currentColor"
            fillOpacity="0.42"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          {/* Left & Right Scalloped Bat Wings (Cánh dơi khía 3 múi cổ điển) */}
          <path
            d="M225 44 C214 34, 198 32, 186 42 C194 45, 196 51, 192 56 C200 53, 206 54, 210 59 C215 54, 221 53, 226 51 Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <path
            d="M235 44 C246 34, 262 32, 274 42 C266 45, 264 51, 268 56 C260 53, 254 54, 250 59 C245 54, 239 53, 234 51 Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {/* Small decorative bat tail & flanking cloud curls */}
          <path d="M228 51 L230 57 L232 51" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <path
            d="M174 48 C178 44, 182 44, 184 48 M286 48 C282 44, 278 44, 276 48"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
      ))}

      {/* === AUTHENTIC VIETNAMESE ROUND LONGEVITY SEAL "壽" (VIÊN THỌ CỔ) === */}
      {/* Faithful symmetrical architectural strokes matching traditional Vietnamese altar/woodcarving Chữ Thọ tròn */}
      <g
        stroke="currentColor"
        strokeWidth="10.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {/* Top "士" crown cap curving gracefully inside upper arc */}
        <path d="M168 112 C188 94, 272 94, 292 112" />
        <line x1="230" y1="90" x2="230" y2="178" />
        <line x1="146" y1="138" x2="314" y2="138" />
        <line x1="120" y1="176" x2="340" y2="176" />

        {/* Left & Right outer circular bracket arms of the Round Thọ */}
        <path d="M146 138 V206 H184 V176" />
        <path d="M314 138 V206 H276 V176" />
        <path d="M120 176 C100 208, 100 264, 124 298 H168 V246 H134 V272 H152" />
        <path d="M340 176 C360 208, 360 264, 336 298 H292 V246 H326 V272 H308" />

        {/* Center crossbar & sacred inner "口" heart medallion */}
        <line x1="120" y1="216" x2="340" y2="216" />
        <rect x="196" y="216" width="68" height="54" rx="4" fill="currentColor" fillOpacity="0.16" />
        <line x1="230" y1="270" x2="230" y2="368" />

        {/* Lower symmetrical longevity roots ("寸" & mirrored anchor curls) */}
        <path d="M146 322 H314" />
        <path d="M168 352 C194 368, 266 368, 292 352" />
        <path d="M196 294 V352 M264 294 V352" />
        <path d="M172 294 H288" />
      </g>
    </svg>
  );
};

/* ========================================================================== */
/* 5. VÂN MÂY ĐAO LỬA THỜI LÝ – TRẦN (FLAMING-SWORD IMPERIAL CLOUDS)         */
/* ========================================================================== */

/** Single Authentic Lý–Trần "Đao Lửa" (Flaming-Sword / Ruyi) Cloud Motif */
const LyTranCloudMotif: React.FC = () => (
  <g>
    {/* Iconic Trefoil Như Ý (Ruyi) Cloud Head with nested spiral curls */}
    <path
      d="M34 80 C16 74, 14 50, 32 42 C36 22, 60 14, 78 26 C92 4, 134 6, 148 28 C168 18, 192 32, 188 54 C204 62, 198 84, 174 84 C158 84, 142 74, 126 82 C108 92, 86 80, 68 86 C52 90, 42 84, 34 80 Z"
      fill="currentColor"
      fillOpacity="0.17"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    {/* Deep inner spiral whorls inside the 3 main cloud lobes */}
    <path
      d="M50 62 C50 48, 66 42, 76 50 C84 56, 78 68, 68 68 C60 68, 58 60, 64 56"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M98 46 C102 32, 122 30, 128 44 C132 54, 120 62, 112 58 C105 55, 107 47, 114 47"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <path
      d="M148 64 C154 52, 168 54, 170 66 C170 73, 160 77, 154 72 C151 69, 153 65, 157 65"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
    />
    {/* Sweeping tapered "Đao Lửa" (Flaming-Sword Ribbon Tails) */}
    <path
      d="M26 84 C54 88, 76 106, 112 102 C142 98, 166 112, 206 96 C182 118, 146 114, 114 114 C82 114, 52 102, 26 84 Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M44 108 C78 122, 124 128, 176 116 C150 132, 104 134, 62 120 Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.25"
    />
  </g>
);

const FiveCloudsWatermarkSvg: React.FC = () => (
  <svg viewBox="0 0 460 440" fill="none" className="w-full h-full">
    <circle cx="230" cy="220" r="196" stroke="currentColor" strokeWidth="1.2" strokeDasharray="6 6" strokeOpacity="0.48" />

    {/* Center Radiant Pearl (Ngọc Minh Châu) surrounded by 5 Swirling Clouds */}
    <g transform="translate(230 220)">
      <circle cx="0" cy="0" r="26" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="0" cy="0" r="16" stroke="currentColor" strokeWidth="1.15" strokeDasharray="3 3" />
      <path d="M0 -10 C6 -10, 9 -3, 6 3 C2 9, -6 7, -7 1 C-8 -4, -3 -6, 0 -3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      {/* Sacred radiating flame tongues around central pearl */}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <path
          key={deg}
          d="M0 -28 C4 -36, 2 -44, 0 -48 C-2 -44, -4 -36, 0 -28 Z"
          fill="currentColor"
          fillOpacity="0.26"
          transform={`rotate(${deg})`}
        />
      ))}
    </g>

    {/* 5 Swirling Lý–Trần Đao Lửa Clouds */}
    {[
      { x: 230, y: 100, s: 0.78, r: 0 },
      { x: 108, y: 186, s: 0.68, r: -26 },
      { x: 352, y: 186, s: 0.68, r: 26 },
      { x: 136, y: 334, s: 0.72, r: 16 },
      { x: 326, y: 334, s: 0.72, r: -16 },
    ].map((c, idx) => (
      <g
        key={idx}
        transform={`translate(${c.x} ${c.y}) rotate(${c.r}) scale(${c.s}) translate(-110 -70)`}
      >
        <LyTranCloudMotif />
      </g>
    ))}
  </svg>
);

/* ========================================================================== */
/* 6. RỪNG TRÚC QUÂN TỬ & THÁI HỒ THẠCH (AUTHENTIC INK BAMBOO GROVE)         */
/* ========================================================================== */

/** Draws a realistic hollow segmented bamboo culm with flared double-ring nodes */
const BambooCulm: React.FC<{
  xBase: number;
  xTop: number;
  width: number;
  nodesY: number[];
  opacity?: number;
}> = ({ xBase, xTop, width, nodesY, opacity = 1 }) => {
  const yStart = 408;
  const yEnd = 24;
  const interpX = (y: number) => xBase + ((xTop - xBase) * (yStart - y)) / (yStart - yEnd);
  const segYs = [yStart, ...nodesY, yEnd];

  return (
    <g opacity={opacity}>
      {segYs.slice(0, -1).map((y1, idx) => {
        const y2 = segYs[idx + 1];
        const x1 = interpX(y1);
        const x2 = interpX(y2);
        const hw = width / 2;
        return (
          <g key={idx}>
            <polygon
              points={`${x1 - hw},${y1 - 2} ${x2 - hw * 0.94},${y2 + 2} ${x2 + hw * 0.94},${y2 + 2} ${x1 + hw},${y1 - 2}`}
              fill="currentColor"
              fillOpacity="0.22"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            {/* Highlight line inside culm for round cylindrical volume */}
            <line
              x1={x1 - hw * 0.35}
              y1={y1 - 4}
              x2={x2 - hw * 0.32}
              y2={y2 + 4}
              stroke="currentColor"
              strokeWidth="0.9"
              strokeOpacity="0.45"
            />
          </g>
        );
      })}
      {/* Prominent flared double-ring bamboo nodes (Mắt trúc đặc trưng) */}
      {nodesY.map((ny, i) => {
        const nx = interpX(ny);
        const nw = width * 0.78;
        return (
          <g key={`n-${i}`}>
            <path
              d={`M${nx - nw} ${ny} C${nx - nw * 0.4} ${ny + 2.5}, ${nx + nw * 0.4} ${ny + 2.5}, ${nx + nw} ${ny - 1}`}
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d={`M${nx - nw * 0.85} ${ny - 3.5} C${nx} ${ny - 1.5}, ${nx + nw * 0.5} ${ny - 2}, ${nx + nw * 0.85} ${ny - 4}`}
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>
        );
      })}
    </g>
  );
};

const BambooForestWatermarkSvg: React.FC = () => (
  <svg viewBox="0 0 460 440" fill="none" className="w-full h-full">
    {/* Distant misty bamboo silhouettes */}
    <BambooCulm xBase={68} xTop={84} width={6} nodesY={[324, 240, 156, 78]} opacity={0.38} />
    <BambooCulm xBase={206} xTop={216} width={5.5} nodesY={[338, 254, 170, 92]} opacity={0.36} />
    <BambooCulm xBase={386} xTop={368} width={6} nodesY={[330, 244, 162, 84]} opacity={0.38} />

    {/* Foreground bold segmented bamboo stalks */}
    <BambooCulm xBase={116} xTop={138} width={12} nodesY={[332, 246, 162, 82]} />
    <BambooCulm xBase={168} xTop={158} width={8.5} nodesY={[348, 266, 184, 102]} opacity={0.86} />
    <BambooCulm xBase={268} xTop={286} width={12.5} nodesY={[322, 236, 152, 72]} />
    <BambooCulm xBase={328} xTop={346} width={8.5} nodesY={[340, 258, 174, 96]} opacity={0.84} />

    {/* Slender angled side shoots emerging strictly from bamboo nodes */}
    <path
      d="M132 162 C158 140, 188 124, 224 114 M126 246 C96 226, 66 216, 34 212 M161 184 C136 168, 110 158, 78 156 M278 152 C312 132, 346 118, 386 112 M273 236 C242 216, 210 206, 174 204 M336 258 C366 240, 396 232, 428 232 M283 72 C252 54, 220 44, 186 44"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
    />

    {/* Lush overlapping lanceolate bamboo leaf clusters (Lá trúc chữ Nhân 人 & chữ Cá 个) */}
    {[
      'M142 154 C168 122, 202 104, 244 96 C212 122, 178 142, 142 154 Z',
      'M148 160 C184 148, 222 152, 258 172 C220 176, 182 172, 148 160 Z',
      'M172 138 C196 106, 226 86, 260 76 C236 104, 206 126, 172 138 Z',
      'M122 242 C90 216, 56 204, 18 202 C52 224, 86 236, 122 242 Z',
      'M118 248 C84 242, 52 250, 24 268 C58 266, 90 260, 118 248 Z',
      'M158 182 C126 160, 92 150, 54 150 C88 170, 124 180, 158 182 Z',
      'M152 186 C122 184, 92 194, 68 214 C98 208, 128 200, 152 186 Z',
      'M282 148 C316 118, 354 102, 400 94 C366 122, 324 140, 282 148 Z',
      'M286 156 C324 150, 364 160, 402 182 C362 184, 322 174, 286 156 Z',
      'M314 132 C340 100, 372 82, 412 72 C382 100, 350 120, 314 132 Z',
      'M270 232 C234 208, 198 200, 156 202 C194 222, 232 232, 270 232 Z',
      'M266 240 C234 236, 202 246, 172 264 C206 262, 238 254, 266 240 Z',
      'M340 254 C374 232, 406 224, 444 224 C410 244, 376 254, 340 254 Z',
      'M342 260 C374 260, 404 272, 430 292 C398 286, 368 276, 342 260 Z',
      'M280 72 C248 50, 214 40, 176 42 C210 62, 246 70, 280 72 Z',
      'M276 78 C246 74, 218 82, 192 98 C222 96, 250 90, 276 78 Z',
    ].map((leaf, i) => (
      <path
        key={i}
        d={leaf}
        fill="currentColor"
        fillOpacity={i % 3 === 0 ? 0.42 : i % 3 === 1 ? 0.3 : 0.22}
      />
    ))}

    {/* Sculpted Scholar's Garden Rock (Thái Hồ Thạch) & Wild Orchid Grass at Base */}
    <g>
      <path
        d="M44 416 C56 378, 86 356, 124 364 C144 342, 186 338, 216 362 C248 346, 294 352, 326 372 C362 368, 392 384, 412 416 Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      {/* Natural rock hollows & ink texture creases */}
      <ellipse cx="176" cy="382" rx="14" ry="8" stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity="0.08" />
      <path
        d="M92 396 C106 382, 126 380, 144 392 M242 386 C264 374, 286 376, 304 392 M344 398 C362 390, 378 392, 392 404"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />
      {/* Graceful arching wild orchid blades (Cỏ lan chân trúc) */}
      <path
        d="M84 412 C74 378, 56 356, 34 344 M94 412 C96 380, 108 360, 126 346 M354 412 C368 380, 388 362, 414 354 M344 412 C338 382, 326 364, 308 352"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </g>
  </svg>
);

/* ========================================================================== */
/* 7. TRANH SƠN THỦY HỮU TÌNH (KARST PEAKS, WATERFALL, PAVILION, PINE & BOAT) */
/* ========================================================================== */

const LandscapeInkWatermarkSvg: React.FC = () => (
  <svg viewBox="0 0 480 390" fill="none" className="w-full h-full">
    {/* Full Moon & V-formation of Distant Flying Birds */}
    <circle cx="376" cy="64" r="30" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.4" />
    <path
      d="M276 62 Q285 55 294 62 Q303 55 312 62 M298 80 Q305 74 312 80 Q319 74 326 80 M250 78 Q256 73 262 78 Q268 73 274 78 M328 92 Q333 88 338 92 Q343 88 348 92"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
    />

    {/* Far Towering Limestone Karst Mountains (Núi đá vôi trùng điệp) */}
    <path
      d="M12 246 C38 190, 62 118, 96 84 C116 64, 134 92, 152 130 C174 98, 198 52, 224 66 C254 82, 272 146, 300 148 C332 150, 356 90, 390 108 C420 124, 444 176, 466 218 V264 H12 Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    {/* Traditional ink-wash axe-cut rock ridge strokes (Nét phết rìu sơn thủy) */}
    <path
      d="M96 84 C104 124, 118 158, 134 192 M84 114 C90 142, 98 166, 108 188 M224 66 C228 106, 240 144, 258 180 M208 98 C212 128, 220 156, 232 182 M390 108 C382 142, 372 172, 360 202 M408 134 C402 162, 394 184, 384 206"
      stroke="currentColor"
      strokeWidth="1.05"
      strokeOpacity="0.58"
      strokeLinecap="round"
    />

    {/* Cascading Multi-Tier Mountain Waterfall (Thác nước đổ xuống khe núi) */}
    <g>
      <path
        d="M276 146 C274 172, 278 194, 274 226 M282 146 C281 174, 285 196, 283 226 M288 148 C288 174, 291 196, 291 224"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeOpacity="0.72"
        strokeDasharray="6 3"
      />
      {/* Misty waterfall splash clouds at bottom of cascade */}
      <path
        d="M260 228 C268 220, 278 220, 284 226 C290 220, 300 222, 304 230"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />
    </g>

    {/* Mid-ground Rocky Promontory & Rolling Hills */}
    <path
      d="M18 278 C66 228, 114 172, 166 180 C212 188, 240 236, 288 228 C332 220, 374 182, 420 216 C440 230, 454 246, 466 264 V290 H18 Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.6"
    />

    {/* Authentic 2-Tier Vietnamese Ancestral Pavilion (Thủy Tạ / Đình Mái Đao Cong) */}
    <g transform="translate(128 122)">
      {/* Stone foundation plinth & steps */}
      <rect x="6" y="54" width="68" height="7" fill="currentColor" fillOpacity="0.34" stroke="currentColor" strokeWidth="1.2" />
      {/* Wooden pillars & carved railing balustrade */}
      <path d="M16 54 V35 M32 54 V35 M48 54 V35 M64 54 V35 M14 48 H66 M14 44 H66" stroke="currentColor" strokeWidth="1.5" />
      {/* Lower sweeping curved roof with upturned dragon eaves (Mái đao cong tầng 1) */}
      <path
        d="M0 35 C18 33, 28 28, 40 22 C52 28, 62 33, 80 35 C72 39, 64 38, 56 36 H24 C16 38, 8 39, 0 35 Z"
        fill="currentColor"
        fillOpacity="0.4"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      {/* Upper curved roof tier with finial spire (Tầng mái thứ 2 & Nóc đỉnh) */}
      <path
        d="M12 22 C24 20, 32 14, 40 6 C48 14, 56 20, 68 22 C60 25, 52 24, 46 23 H34 C28 24, 20 25, 12 22 Z"
        fill="currentColor"
        fillOpacity="0.34"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <line x1="40" y1="0" x2="40" y2="7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </g>

    {/* Ancient Gnarled Pine Tree (Cây Tùng cổ thụ tán quạt trên vách đá trái) */}
    <g>
      <path d="M16 336 C38 308, 68 288, 108 296 V344 H16 Z" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.4" />
      {/* Twisting scaly pine trunk & leaning boughs */}
      <path
        d="M66 300 C62 272, 76 246, 66 218 C62 204, 76 188, 102 184"
        stroke="currentColor"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path d="M68 238 C88 230, 106 230, 128 224 M64 256 C48 250, 36 250, 24 254" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      {/* Fan-shaped Pine-Needle Canopies (Tán lá Tùng xòe quạt đặc trưng) */}
      {[
        [104, 184, 30],
        [72, 198, 24],
        [128, 224, 26],
        [34, 250, 22],
      ].map(([px, py, r], i) => (
        <g key={i} transform={`translate(${px} ${py})`}>
          {[-75, -56, -38, -19, 0, 19, 38, 56, 75].map((deg) => {
            const rad = ((deg - 90) * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1="0"
                y1="0"
                x2={Math.cos(rad) * r}
                y2={Math.sin(rad) * r * 0.65}
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinecap="round"
              />
            );
          })}
          <path d={`M${-r} 0 A${r} ${r * 0.6} 0 0 1 ${r} 0 Z`} fill="currentColor" fillOpacity="0.22" />
        </g>
      ))}
    </g>

    {/* Arched Stone Footbridge with Handrail Posts (Cầu đá vòm cổ) */}
    <g>
      <path d="M332 290 Q368 254 404 290" stroke="currentColor" strokeWidth="3.2" fill="none" />
      <path d="M338 290 Q368 264 398 290" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.72" fill="none" />
      <path d="M342 280 V272 M355 270 V262 M368 266 V258 M381 270 V262 M394 280 V272" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M338 274 Q368 248 398 274" stroke="currentColor" strokeWidth="1.2" fill="none" />
    </g>

    {/* Tranquil Winding River Ripples (Mặt sông gợn sóng) */}
    <path
      d="M28 312 C110 300, 192 324, 276 310 C342 298, 400 312, 456 304"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
    />
    <path
      d="M68 336 C150 326, 228 348, 312 334 C368 326, 412 336, 444 330"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeOpacity="0.74"
    />
    <path
      d="M126 358 C196 350, 266 364, 344 354"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeOpacity="0.54"
    />

    {/* Detailed Vietnamese Wooden Sampan Boat & Boatman wearing Conical Hat (Thuyền nan & Nón lá) */}
    <g transform="translate(226 306)">
      {/* Curved sampan hull */}
      <path
        d="M0 14 Q28 28 60 12 L52 21 Q28 32 8 21 Z"
        fill="currentColor"
        fillOpacity="0.5"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      {/* Woven bamboo boat canopy (Mui thuyền nan) */}
      <path
        d="M24 15 C26 4, 42 4, 44 15 Z"
        fill="currentColor"
        fillOpacity="0.28"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path d="M30 7 V15 M38 7 V15" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.7" />
      {/* Standing boatman figure */}
      <path d="M13 15 L15 4 L20 15 Z" fill="currentColor" fillOpacity="0.55" />
      {/* Unmistakable Vietnamese Conical Hat (Nón Lá) */}
      <path d="M8 4 L16 -3 L24 4 Z" fill="currentColor" fillOpacity="0.75" stroke="currentColor" strokeWidth="0.9" />
      {/* Long bamboo rowing pole dipping into water */}
      <line x1="18" y1="8" x2="36" y2="28" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </g>
  </svg>
);

/* ========================================================================== */
/* 8. WATERMARK RENDERER                                                      */
/* ========================================================================== */

export interface ChronicleWatermarkProps {
  type: ChronicleWatermarkType;
  color: string;
  opacity: number;
  scale: number;
}

export const ChronicleWatermark: React.FC<ChronicleWatermarkProps> = ({
  type,
  color,
  opacity,
  scale,
}) => {
  if (type === 'none') return null;

  const clampedOpacity = Math.min(0.4, Math.max(0.02, opacity));
  const clampedScale = Math.min(1.5, Math.max(0.55, scale));

  const renderSvg = () => {
    switch (type) {
      case 'dong-son-drum':
        return <DongSonWatermarkSvg />;
      case 'vietnam-lotus':
        return <LotusWatermarkSvg />;
      case 'cranes-pine':
        return <CraneWatermarkSvg />;
      case 'longevity-five-bats':
        return <ThoCharacterWatermarkSvg />;
      case 'ly-tran-clouds':
        return <FiveCloudsWatermarkSvg />;
      case 'bamboo-grove':
        return <BambooForestWatermarkSvg />;
      case 'landscape-ink':
        return <LandscapeInkWatermarkSvg />;
      default:
        return null;
    }
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
    >
      <div
        className="w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] shrink-0 transition-transform duration-150"
        style={{
          color,
          opacity: clampedOpacity,
          transform: `scale(${clampedScale})`,
        }}
      >
        {renderSvg()}
      </div>
    </div>
  );
};
