import React, { useId } from 'react';
import { WatermarkLayerProps, WatermarkStyleId } from './decorationTypes';

/**
 * Museum-Grade Vietnamese Heritage Circular Medallion Watermarks (100% Inline SVG).
 * Composed inside unified circular archival medallions (viewBox="0 0 460 460")
 * with fine-line engraving (0.6pt–1.6pt) and soft translucent ink washes so every motif
 * is immediately recognizable at delicate archival opacities (3%–15%):
 *  01. Trống đồng Đông Sơn ('dong-son-drum')       — Ngọc Lũ sunburst, dancers/deer, 8 Chim Lạc
 *  02. Đài Sen Việt Nam    ('vietnam-lotus')       — Concentric multi-tier lotus, veined leaves & Thủy Ba waves
 *  03. Song Hạc & Tùng     ('cranes-pine')         — Pair of Red-Crowned Cranes, misty sun, bonsai pine & clouds
 *  04. Viên Thọ Ngũ Phúc   ('longevity-five-bats') — Hollow engraved Round Chữ Thọ + 5 Ngũ Phúc bats & clouds
 *  05. Vân mây Đao Lửa     ('ly-tran-clouds')      — Radiant Ngọc Minh Châu encircled by Lý–Trần Đao Lửa clouds
 *  06. Rừng Trúc Quân Tử   ('bamboo-grove')        — Segmented bamboo culms, calligraphic leaves, Thái Hồ rock & mist
 *  07. Tranh Sơn thủy      ('landscape-ink')       — Karst peaks, waterfall, 2-tier Đình mái đao, pine & sampan boat
 */

/* ========================================================================== */
/* 01. TRỐNG ĐỒNG ĐÔNG SƠN (NGỌC LŨ BRONZE DRUM PROTOTYPE)                   */
/* ========================================================================== */

const DongSonDrumSvg: React.FC = () => {
  const rays = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);
  const outerComb = Array.from({ length: 90 }, (_, i) => (i * 360) / 90);
  const innerComb = Array.from({ length: 64 }, (_, i) => (i * 360) / 64);
  const tangentCircles = Array.from({ length: 34 }, (_, i) => (i * 360) / 34);
  const sawTeeth = Array.from({ length: 46 }, (_, i) => (i * 360) / 46);
  const birds = Array.from({ length: 8 }, (_, i) => (i * 360) / 8);
  const festivalFigures = Array.from({ length: 12 }, (_, i) => (i * 360) / 12);

  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Concentric Bronze Tympanum Structural Rings */}
      <circle cx="230" cy="230" r="222" strokeWidth="2.2" />
      <circle cx="230" cy="230" r="215" strokeWidth="0.95" />
      <circle cx="230" cy="230" r="204" strokeWidth="1.25" />
      <circle cx="230" cy="230" r="192" strokeWidth="1.1" />
      <circle cx="230" cy="230" r="144" strokeWidth="1.35" />
      <circle cx="230" cy="230" r="134" strokeWidth="0.9" />
      <circle cx="230" cy="230" r="102" strokeWidth="1.2" />
      <circle cx="230" cy="230" r="91" strokeWidth="0.95" />
      <circle cx="230" cy="230" r="80" strokeWidth="1.15" />

      {/* Outer Band 1: Fine Comb-Teeth (Răng lược ngoài) */}
      {outerComb.map((deg) => (
        <line
          key={`oc-${deg}`}
          x1="230"
          y1="15.5"
          x2="230"
          y2="25.5"
          strokeWidth="0.9"
          transform={`rotate(${deg} 230 230)`}
        />
      ))}

      {/* Outer Band 2: Sawtooth Chevrons (Hoa văn răng cưa Đông Sơn) */}
      {sawTeeth.map((deg) => (
        <polygon
          key={`saw-${deg}`}
          points="230,27 224.5,37.5 235.5,37.5"
          strokeWidth="0.8"
          fill="currentColor"
          fillOpacity="0.14"
          transform={`rotate(${deg} 230 230)`}
        />
      ))}

      {/* Signature Band 3: 8 Iconic Ngọc Lũ Flying Chim Lạc (Counter-Clockwise) */}
      {birds.map((deg) => (
        <g key={`lac-${deg}`} transform={`rotate(${deg} 230 230)`}>
          {/* Long pointed straight Đông Sơn Lạc bird beak */}
          <path
            d="M174 60 L194 58 L194 63 Z"
            fill="currentColor"
            fillOpacity="0.38"
            strokeWidth="0.95"
          />
          {/* Head, eye & sweeping feather crest (Mào chim Lạc) */}
          <circle cx="199" cy="59.5" r="3.8" fill="currentColor" fillOpacity="0.22" strokeWidth="1" />
          <circle cx="198" cy="59" r="1" fill="currentColor" stroke="none" />
          <path d="M200 55.5 C204 49, 212 47, 221 50 M202 56.5 C207 52, 213 51, 218 53" strokeWidth="1.05" />
          {/* Streamlined geometric torso */}
          <path
            d="M202 61.5 C210 64.5, 219 63.5, 230 60 C240 57, 250 59, 257 64.5 C246 67.5, 234 70, 222 70 C213 70, 205 67.5, 200 63.5 Z"
            fill="currentColor"
            fillOpacity="0.22"
            strokeWidth="1.1"
          />
          {/* Upper & lower outstretched wings with fine feather lines */}
          <path
            d="M220 61.5 C222 50, 234 44, 249 46 C241 51.5, 237 57, 234 61.5 Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1"
          />
          <path d="M227 57.5 L238 47.5 M231 59.5 L244 47.5" strokeWidth="0.75" opacity="0.75" />
          <path
            d="M223 69 C229 76.5, 239 81, 250 79 C242 74.5, 236 72, 232 69 Z"
            fill="currentColor"
            fillOpacity="0.14"
            strokeWidth="0.95"
          />
          {/* Forked tail plume & dangling legs */}
          <path
            d="M254 62.5 L278 58 L265 65.5 L276 71 L254 66.5"
            fill="currentColor"
            fillOpacity="0.2"
            strokeWidth="0.95"
          />
          <path d="M217 70 L210 80 L205 80 M223 70 L218 81 L212 82" strokeWidth="0.95" />
        </g>
      ))}

      {/* Band 4: Dotted Tangent Circles (Vòng tròn tiếp tuyến Đông Sơn) */}
      {tangentCircles.map((deg) => (
        <g key={`tc-${deg}`} transform={`rotate(${deg} 230 230)`}>
          <circle cx="230" cy="91" r="4.2" strokeWidth="0.85" fill="currentColor" fillOpacity="0.06" />
          <circle cx="230" cy="91" r="1.4" fill="currentColor" fillOpacity="0.55" stroke="none" />
          <line x1="234" y1="88.5" x2="242" y2="93.5" strokeWidth="0.7" opacity="0.6" />
        </g>
      ))}

      {/* Band 5: Ceremonial Ngọc Lũ Band — Alternating Plumed Dancers & Stylized Deer (Hình người múa & Hươu) */}
      {festivalFigures.map((deg, idx) => (
        <g key={`fig-${deg}`} transform={`rotate(${deg} 230 230)`}>
          {idx % 2 === 0 ? (
            /* Stylized Đông Sơn Plumed Dancer (Người hóa trang lông chim múa lễ hội) */
            <g strokeWidth="0.95">
              {/* Tall sweeping feather headdress */}
              <path d="M230 107 C225 101, 221 101, 217 104 M230 107 C235 101, 239 101, 243 104" strokeWidth="0.85" />
              <circle cx="230" cy="109" r="2.2" fill="currentColor" fillOpacity="0.35" />
              {/* Triangular warrior/dancer tunic */}
              <path d="M225 112 L235 112 L238 122 L222 122 Z" fill="currentColor" fillOpacity="0.2" />
              {/* Raised ceremonial arms holding spear/plume & striding legs */}
              <path d="M225 114 L217 110 M235 114 L243 110 M226 122 L223 129 M234 122 L237 129" />
            </g>
          ) : (
            /* Stylized Đông Sơn Horned Deer (Hươu cổ Đông Sơn) */
            <g strokeWidth="0.95">
              {/* Deer body & slender legs */}
              <path
                d="M219 118 C224 115, 234 115, 240 117 L239 122 C233 123, 224 123, 219 121 Z"
                fill="currentColor"
                fillOpacity="0.2"
              />
              {/* Arched neck, head & branched antlers */}
              <path d="M221 117 L216 111 L211 112 M216 111 L214 105 M216 110 L219 106" />
              {/* 4 striding deer legs & short tail */}
              <path d="M222 122 L219 129 M225 122 L224 129 M235 122 L234 129 M238 122 L241 129 M240 118 L244 115" />
            </g>
          )}
        </g>
      ))}

      {/* Band 6: Inner Fine Comb-Teeth */}
      {innerComb.map((deg) => (
        <line
          key={`ic-${deg}`}
          x1="230"
          y1="140"
          x2="230"
          y2="148.5"
          strokeWidth="0.8"
          transform={`rotate(${deg} 230 230)`}
        />
      ))}

      {/* Central Iconic 14-Ray Đông Sơn Sunburst Star & Peacock-Eye Chevrons */}
      {rays.map((deg) => (
        <g key={`ray-${deg}`} transform={`rotate(${deg} 230 230)`}>
          <polygon
            points="230,151 222.5,193 237.5,193"
            fill="currentColor"
            fillOpacity="0.32"
            strokeWidth="1.05"
          />
          <line x1="230" y1="154" x2="230" y2="191" strokeWidth="0.75" />
          {/* Nested Peacock-Eye V-Chevrons (Hoa văn lông công) */}
          <g transform="rotate(12.857 230 230)">
            <path
              d="M224 156 L230 181 L236 156 M226 160 L230 174 L234 160 M228 164 L230 169 L232 164"
              strokeWidth="0.78"
              opacity="0.85"
            />
            <circle cx="230" cy="154" r="1.35" fill="currentColor" fillOpacity="0.6" stroke="none" />
          </g>
        </g>
      ))}

      {/* Raised Central Sun Boss */}
      <circle cx="230" cy="230" r="34" fill="currentColor" fillOpacity="0.18" strokeWidth="1.6" />
      <circle cx="230" cy="230" r="24" strokeWidth="0.95" strokeDasharray="3 3" />
      <circle cx="230" cy="230" r="13" fill="currentColor" fillOpacity="0.22" strokeWidth="1.1" />
      <circle cx="230" cy="230" r="4.5" fill="currentColor" fillOpacity="0.52" stroke="none" />
    </g>
  );
};

/* ========================================================================== */
/* 02. ĐÀI SEN VIỆT NAM (SYMMETRICAL CONCENTRIC LOTUS MEDALLION + THỦY BA)    */
/* ========================================================================== */

const VietnamLotusSvg: React.FC<{ clipId: string }> = ({ clipId }) => {
  const petals8 = Array.from({ length: 8 }, (_, i) => i * 45);
  const petals16 = Array.from({ length: 16 }, (_, i) => i * 22.5 + 11.25);

  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <clipPath id={clipId}>
          <circle cx="230" cy="230" r="214" />
        </clipPath>
      </defs>

      {/* Outer Archival Medallion Rim */}
      <circle cx="230" cy="230" r="222" strokeWidth="1.5" />
      <circle cx="230" cy="230" r="214" strokeWidth="0.8" opacity="0.65" />

      <g clipPath={`url(#${clipId})`}>
        {/* Symmetrical Top & Bottom Scalloped Thủy Ba Water Wave Arcs */}
        {[128, 179, 230, 281, 332].map((cx) => (
          <g key={`wb-${cx}`}>
            {/* Bottom wave tier */}
            <path d={`M${cx - 32} 444 A32 24 0 0 1 ${cx + 32} 444`} strokeWidth="1.05" fill="currentColor" fillOpacity="0.06" />
            <path d={`M${cx - 24} 444 A24 18 0 0 1 ${cx + 24} 444`} strokeWidth="0.8" opacity="0.72" />
            <path d={`M${cx - 16} 444 A16 12 0 0 1 ${cx + 16} 444`} strokeWidth="0.65" opacity="0.58" />
            {/* Top mirrored wave tier */}
            <path d={`M${cx - 32} 16 A32 24 0 0 0 ${cx + 32} 16`} strokeWidth="1.05" fill="currentColor" fillOpacity="0.06" />
            <path d={`M${cx - 24} 16 A24 18 0 0 0 ${cx + 24} 16`} strokeWidth="0.8" opacity="0.72" />
            <path d={`M${cx - 16} 16 A16 12 0 0 0 ${cx + 16} 16`} strokeWidth="0.65" opacity="0.58" />
          </g>
        ))}

        {/* 4 Symmetrical Ruffled Lotus Leaves with Radiating Veins framing the corners */}
        {[45, 135, 225, 315].map((deg) => (
          <g key={`leaf-${deg}`} transform={`rotate(${deg} 230 230)`}>
            <path
              d="M174 88 C184 54, 206 42, 230 48 C254 42, 276 54, 286 88 C272 106, 250 114, 230 112 C210 114, 188 106, 174 88 Z"
              fill="currentColor"
              fillOpacity="0.1"
              strokeWidth="1.15"
            />
            <circle cx="230" cy="84" r="2.2" fill="currentColor" fillOpacity="0.5" stroke="none" />
            <path
              d="M230 84 L188 74 M230 84 L204 54 M230 84 L230 48 M230 84 L256 54 M230 84 L272 74 M230 84 L260 104 M230 84 L200 104"
              strokeWidth="0.65"
              opacity="0.65"
            />
          </g>
        ))}

        {/* 4 Symmetrical Pointed Lotus Buds & Curving Stems at Cardinal Axes */}
        {[0, 90, 180, 270].map((deg) => (
          <g key={`bud-${deg}`} transform={`rotate(${deg} 230 230)`}>
            <path
              d="M230 34 C242 54, 244 74, 230 92 C216 74, 218 54, 230 34 Z"
              fill="currentColor"
              fillOpacity="0.16"
              strokeWidth="1.1"
            />
            <path d="M230 38 C236 54, 236 72, 230 88 M230 38 C224 54, 224 72, 230 88" strokeWidth="0.68" opacity="0.65" />
            {/* Flanking leaf curls */}
            <path
              d="M214 82 C202 74, 194 64, 196 52 C206 58, 214 68, 218 80 M246 82 C258 74, 266 64, 264 52 C254 58, 246 68, 242 80"
              strokeWidth="0.9"
              fill="currentColor"
              fillOpacity="0.08"
            />
          </g>
        ))}

        {/* === GRAND 3-RING CONCENTRIC BLOOMING VIETNAMESE LOTUS === */}
        {/* Outer Ring: 16 Sculpted Pointed Lotus Petals */}
        {petals16.map((deg) => (
          <g key={`p16-${deg}`} transform={`rotate(${deg} 230 230)`}>
            <path
              d="M230 78 C246 112, 248 152, 230 184 C212 152, 214 112, 230 78 Z"
              fill="currentColor"
              fillOpacity="0.09"
              strokeWidth="1.05"
            />
            <path d="M230 86 V174" strokeWidth="0.55" opacity="0.55" />
          </g>
        ))}

        {/* Mid Ring: 8 Broad Veined Hero Petals */}
        {petals8.map((deg) => (
          <g key={`p8m-${deg}`} transform={`rotate(${deg} 230 230)`}>
            <path
              d="M230 96 C252 126, 254 166, 230 198 C206 166, 208 126, 230 96 Z"
              fill="currentColor"
              fillOpacity="0.16"
              strokeWidth="1.25"
            />
            <path
              d="M230 104 V190 M230 132 C238 144, 240 160, 236 176 M230 132 C222 144, 220 160, 224 176"
              strokeWidth="0.65"
              opacity="0.65"
            />
          </g>
        ))}

        {/* Inner Ring: 8 Cupped Heart Petals framing the Seed Pod */}
        {petals8.map((deg) => (
          <g key={`p8i-${deg}`} transform={`rotate(${deg + 22.5} 230 230)`}>
            <path
              d="M230 136 C245 156, 246 184, 230 206 C214 184, 215 156, 230 136 Z"
              fill="currentColor"
              fillOpacity="0.22"
              strokeWidth="1.15"
            />
            <path d="M230 144 V198" strokeWidth="0.6" opacity="0.6" />
          </g>
        ))}

        {/* Fine Stamen Crown Ring (Nhụy sen mảnh tỏa tròn) */}
        <circle cx="230" cy="230" r="46" strokeWidth="0.9" strokeDasharray="2 3.5" opacity="0.78" />
        {Array.from({ length: 24 }, (_, i) => i * 15).map((deg) => (
          <g key={`st-${deg}`} transform={`rotate(${deg} 230 230)`}>
            <line x1="230" y1="194" x2="230" y2="184" strokeWidth="0.7" />
            <circle cx="230" cy="183" r="1.4" fill="currentColor" fillOpacity="0.65" stroke="none" />
          </g>
        ))}

        {/* Central Lotus Seed Pod / Đài Sen (Gương sen & 9 Hạt sen) */}
        <circle cx="230" cy="230" r="34" fill="currentColor" fillOpacity="0.2" strokeWidth="1.4" />
        <circle cx="230" cy="230" r="27" strokeWidth="0.75" opacity="0.7" />
        <circle cx="230" cy="230" r="4.6" fill="currentColor" fillOpacity="0.48" strokeWidth="0.85" />
        {Array.from({ length: 8 }, (_, i) => i * 45).map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <circle
              key={`seed-${deg}`}
              cx={230 + Math.cos(rad) * 16.5}
              cy={230 + Math.sin(rad) * 16.5}
              r="4.1"
              fill="currentColor"
              fillOpacity="0.38"
              strokeWidth="0.8"
            />
          );
        })}
      </g>
    </g>
  );
};

/* ========================================================================== */
/* 03. SONG HẠC & TÙNG (PAIR OF SOARING CRANES, MISTY SUN, BONSAI PINE)       */
/* ========================================================================== */

const DetailedSoaringCrane: React.FC = () => (
  <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    {/* Far Swept-Up Wing with individual scalloped primary feathers */}
    <path
      d="M188 148 C176 106, 152 72, 108 50 C118 68, 126 84, 130 100 C138 118, 152 138, 170 156 Z"
      fill="currentColor"
      fillOpacity="0.14"
      strokeWidth="1.45"
    />
    <path
      d="M118 59 L164 148 M128 69 L172 148 M140 82 L178 148 M152 98 L183 148 M120 76 L154 144"
      strokeWidth="0.85"
      opacity="0.72"
    />
    {/* Graceful Crane Body, Slender S-Neck, Crowned Head & Pointed Beak */}
    <path
      d="M122 184 C146 168, 178 156, 212 152 C238 149, 260 154, 278 142 C294 131, 304 114, 316 108 C324 104, 333 105, 340 108 L368 106 L341 114 C333 118, 326 118, 320 120 C310 126, 300 144, 282 158 C260 174, 228 180, 194 186 C168 190, 144 192, 122 184 Z"
      fill="currentColor"
      fillOpacity="0.2"
      strokeWidth="1.55"
    />
    {/* Red-Crowned patch, eye & characteristic dark throat line */}
    <path d="M320 106 C326 103, 333 104, 337 107" strokeWidth="2.5" />
    <circle cx="333" cy="110" r="1.8" fill="currentColor" stroke="none" />
    <path d="M324 116 C314 123, 306 135, 296 144" strokeWidth="1.9" opacity="0.45" />
    {/* Near Broad Sweeping Wing */}
    <path
      d="M222 154 C218 112, 198 70, 162 42 C176 58, 186 76, 194 94 C180 86, 168 82, 154 80 C172 96, 184 114, 192 132 C202 146, 212 156, 226 162 Z"
      fill="currentColor"
      fillOpacity="0.18"
      strokeWidth="1.5"
    />
    <path
      d="M174 55 L212 152 M186 68 L218 152 M198 84 L222 152 M168 92 L206 150 M180 110 L210 154"
      strokeWidth="0.9"
      opacity="0.75"
    />
    {/* Fluffy Curled Crane Tail Bustle */}
    <path
      d="M132 178 C110 172, 86 178, 66 194 C86 192, 102 190, 118 188 C98 196, 82 208, 72 222 C96 212, 116 202, 138 192 C118 206, 104 218, 96 232 C116 220, 134 206, 150 192 Z"
      fill="currentColor"
      fillOpacity="0.28"
      strokeWidth="1.25"
    />
    {/* Trailing Slender Crane Legs & Dainty Toes */}
    <path d="M168 186 L112 218 L92 226 M98 224 L90 232 M98 224 L86 222" strokeWidth="1.45" />
    <path d="M178 186 L124 226 L104 236 M110 233 L103 242 M110 233 L98 232" strokeWidth="1.35" />
  </g>
);

const CranesPineSvg: React.FC<{ clipId: string }> = ({ clipId }) => (
  <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <defs>
      <clipPath id={clipId}>
        <circle cx="230" cy="230" r="214" />
      </clipPath>
    </defs>

    {/* Circular Medallion Frame */}
    <circle cx="230" cy="230" r="222" strokeWidth="1.5" />
    <circle cx="230" cy="230" r="214" strokeWidth="0.8" opacity="0.65" />

    <g clipPath={`url(#${clipId})`}>
      {/* Misty Rising Sun Disc (Vầng Thái Dương mờ ảo) */}
      <circle cx="176" cy="118" r="46" fill="currentColor" fillOpacity="0.09" strokeWidth="1.2" />
      <circle cx="176" cy="118" r="56" strokeWidth="0.75" strokeDasharray="4 5" opacity="0.45" />

      {/* Upper Swirling Heritage Clouds */}
      <path
        d="M52 108 C72 90, 104 92, 122 106 C140 94, 166 98, 180 112 C156 118, 128 118, 102 116 C82 118, 64 115, 52 108 Z"
        fill="currentColor"
        fillOpacity="0.1"
        strokeWidth="1.05"
      />
      <path
        d="M274 78 C294 64, 326 66, 344 80 C362 70, 388 76, 404 90 C376 96, 348 94, 322 92 C302 94, 286 88, 274 78 Z"
        fill="currentColor"
        fillOpacity="0.09"
        strokeWidth="1.0"
      />

      {/* Upper Hero Crane gliding gracefully left-to-right */}
      <g transform="translate(466 36) scale(-0.76, 0.76)">
        <DetailedSoaringCrane />
      </g>

      {/* Lower Companion Crane soaring upward right-to-left */}
      <g transform="translate(8 148) scale(0.74)">
        <DetailedSoaringCrane />
      </g>

      {/* Gnarled Ancient Bonsai Pine Tree clinging to Craggy Cliff Rock (Lower Right) */}
      <g>
        {/* Craggy cliff boulder */}
        <path
          d="M212 446 C238 394, 282 362, 336 356 C378 352, 414 368, 444 402 V454 H212 Z"
          fill="currentColor"
          fillOpacity="0.15"
          strokeWidth="1.35"
        />
        <path
          d="M262 414 C284 390, 314 380, 346 386 M314 426 C340 408, 370 404, 398 416"
          strokeWidth="0.95"
          opacity="0.62"
        />

        {/* Scaly twisting ancient pine trunk & sweeping branches */}
        <path
          d="M342 366 C332 332, 356 298, 336 266 C318 242, 276 244, 232 254"
          strokeWidth="4.4"
        />
        <path
          d="M336 306 C306 294, 276 298, 242 308 M338 286 C366 274, 392 276, 418 286 M288 246 C298 228, 316 218, 338 214"
          strokeWidth="2.4"
        />

        {/* Authentic Layered Fan-Shaped Pine-Needle Canopies (Tán Tùng hình quạt) */}
        {[
          [232, 254, 34],
          [284, 242, 30],
          [340, 214, 32],
          [392, 258, 30],
          [244, 308, 28],
          [416, 286, 26],
        ].map(([px, py, r], i) => (
          <g key={i} transform={`translate(${px} ${py})`}>
            {[-76, -57, -38, -19, 0, 19, 38, 57, 76].map((deg) => {
              const rad = ((deg - 90) * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1="0"
                  y1="0"
                  x2={Math.cos(rad) * r}
                  y2={Math.sin(rad) * r * 0.62}
                  strokeWidth="1.05"
                />
              );
            })}
            <path
              d={`M${-r} 0 A${r} ${r * 0.58} 0 0 1 ${r} 0 Z`}
              fill="currentColor"
              fillOpacity="0.18"
              strokeWidth="0.9"
            />
          </g>
        ))}
      </g>

      {/* Lower Auspicious Cloud Bank anchoring the bottom-left */}
      <path
        d="M30 376 C58 354, 96 356, 120 374 C148 352, 192 356, 218 378 C246 364, 284 370, 312 388 C278 404, 240 402, 208 396 C174 408, 134 406, 102 396 C72 404, 46 394, 30 376 Z"
        fill="currentColor"
        fillOpacity="0.14"
        strokeWidth="1.2"
      />
      <path d="M64 416 C126 404, 188 424, 254 412" strokeWidth="1.0" opacity="0.65" />
    </g>
  </g>
);

/* ========================================================================== */
/* 04. VIÊN THỌ NGŨ PHÚC (HOLLOW ENGRAVED ROUND CHỮ THỌ + 5 BATS & CLOUDS)    */
/* ========================================================================== */

const LongevityFiveBatsSvg: React.FC = () => {
  const fiveBats = [0, 72, 144, 216, 288];

  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Outer Medallion Frame & Inner Chữ Thọ Rim */}
      <circle cx="230" cy="230" r="222" strokeWidth="1.6" />
      <circle cx="230" cy="230" r="215" strokeWidth="0.75" opacity="0.62" />
      <circle cx="230" cy="230" r="144" strokeWidth="1.8" />
      <circle cx="230" cy="230" r="137" strokeWidth="0.8" opacity="0.72" />

      {/* 5 Ngũ Phúc Bats carrying Lucky Ribbons woven with Circular Auspicious Clouds */}
      {fiveBats.map((deg) => (
        <g key={`bat-${deg}`} transform={`rotate(${deg} 230 230)`}>
          {/* Bat head, pointed ears & expressive eyes */}
          <path
            d="M224 46 L225 36 L230 41 L235 36 L236 46 C235 51, 225 51, 224 46 Z"
            fill="currentColor"
            fillOpacity="0.28"
            strokeWidth="1.05"
          />
          <circle cx="228" cy="44" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="232" cy="44" r="0.9" fill="currentColor" stroke="none" />
          {/* Left & Right Detailed Scalloped Bat Wings (Cánh dơi 3 múi cổ điển) */}
          <path
            d="M224 44 C211 31, 191 29, 176 42 C186 45, 189 53, 184 60 C194 56, 202 57, 207 64 C213 58, 219 56, 225 53 Z"
            fill="currentColor"
            fillOpacity="0.18"
            strokeWidth="1.1"
          />
          <path d="M220 46 L186 44 M218 49 L194 54 M218 52 L206 60" strokeWidth="0.65" opacity="0.65" />
          <path
            d="M236 44 C249 31, 269 29, 284 42 C274 45, 271 53, 276 60 C266 56, 258 57, 253 64 C247 58, 241 56, 235 53 Z"
            fill="currentColor"
            fillOpacity="0.18"
            strokeWidth="1.1"
          />
          <path d="M240 46 L274 44 M242 49 L266 54 M242 52 L254 60" strokeWidth="0.65" opacity="0.65" />
          {/* Auspicious Ribbon & Khánh Lộc Knot held beneath the bat */}
          <path
            d="M226 52 C222 61, 226 70, 230 74 C234 70, 238 61, 234 52"
            strokeWidth="0.95"
          />
          <rect
            x="226.5"
            y="62"
            width="7"
            height="7"
            transform="rotate(45 230 65.5)"
            strokeWidth="0.85"
            fill="currentColor"
            fillOpacity="0.2"
          />
          {/* Connecting Swirling Ruyi Clouds bridging the 5 bats around the ring */}
          <path
            d="M284 48 C295 40, 310 44, 314 56 C324 54, 333 62, 330 72 C318 76, 306 72, 298 66 C290 66, 282 58, 284 48 Z"
            fill="currentColor"
            fillOpacity="0.1"
            strokeWidth="0.95"
          />
          <path d="M296 54 C302 49, 309 53, 307 60 C305 64, 299 63, 299 59" strokeWidth="0.72" />
        </g>
      ))}

      {/* === AUTHENTIC VIETNAMESE ROUND CHỮ THỌ (HOLLOW FINE-LINE DOUBLE ENGRAVED STROKES) === */}
      {/* Styled like classic Vietnamese mother-of-pearl / woodcarving calligraphy (Poster 04) */}
      <g strokeWidth="1.35">
        {/* Outer circular Chữ Thọ band ring */}
        <path
          d="M230 105 C161 105, 105 161, 105 230 C105 299, 161 355, 230 355 C299 355, 355 299, 355 230 C355 161, 299 105, 230 105 Z"
          strokeWidth="0.8"
          strokeDasharray="3 4"
          opacity="0.4"
        />

        {/* Upper Crown Bar "士" (hollow engraved double-bordered stroke) */}
        <rect x="166" y="122" width="128" height="14" rx="4" fill="currentColor" fillOpacity="0.14" />
        <rect x="223" y="110" width="14" height="68" rx="3" fill="currentColor" fillOpacity="0.14" />
        <rect x="142" y="150" width="176" height="14" rx="4" fill="currentColor" fillOpacity="0.14" />

        {/* Horizontal Mid-Upper Spine */}
        <rect x="118" y="178" width="224" height="14" rx="4" fill="currentColor" fillOpacity="0.14" />

        {/* Left & Right Architectural Brackets of Round Thọ */}
        <path
          d="M142 164 H156 V206 H184 V192 H198 V220 H142 Z"
          fill="currentColor"
          fillOpacity="0.13"
        />
        <path
          d="M318 164 H304 V206 H276 V192 H262 V220 H318 Z"
          fill="currentColor"
          fillOpacity="0.13"
        />

        {/* Curved Outer Left & Right Arms hugging the circular silhouette */}
        <path
          d="M118 192 H132 C122 222, 122 254, 134 282 H164 V246 H146 V268 H134 V234 H178 V296 H124 C108 264, 108 222, 118 192 Z"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path
          d="M342 192 H328 C338 222, 338 254, 326 282 H296 V246 H314 V268 H326 V234 H282 V296 H336 C352 264, 352 222, 342 192 Z"
          fill="currentColor"
          fillOpacity="0.14"
        />

        {/* Central Heart Medallion "口" & Vertical Pillar */}
        <rect x="194" y="218" width="72" height="50" rx="4" fill="currentColor" fillOpacity="0.14" />
        <rect x="208" y="230" width="44" height="26" rx="2" fill="none" strokeWidth="1.2" />
        <rect x="223" y="268" width="14" height="82" rx="3" fill="currentColor" fillOpacity="0.14" />

        {/* Lower Symmetrical Roots ("寸" & anchor bars) */}
        <rect x="166" y="284" width="128" height="13" rx="3" fill="currentColor" fillOpacity="0.14" />
        <rect x="144" y="310" width="172" height="13" rx="4" fill="currentColor" fillOpacity="0.14" />
        <rect x="192" y="297" width="13" height="44" rx="2" fill="currentColor" fillOpacity="0.14" />
        <rect x="255" y="297" width="13" height="44" rx="2" fill="currentColor" fillOpacity="0.14" />
        <path
          d="M174 336 C200 350, 260 350, 286 336 L282 348 C256 360, 204 360, 178 348 Z"
          fill="currentColor"
          fillOpacity="0.14"
        />
      </g>
    </g>
  );
};

/* ========================================================================== */
/* 05. VÂN MÂY ĐAO LỬA (LÝ–TRẦN FLAMING-SWORD CLOUDS & NGỌC MINH CHÂU)        */
/* ========================================================================== */

const LyTranCloudMotif: React.FC = () => (
  <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    {/* Iconic Lý–Trần Trefoil Ruyi Cloud Head */}
    <path
      d="M32 82 C14 75, 12 50, 30 42 C34 21, 59 13, 78 25 C93 3, 136 5, 150 28 C170 18, 195 32, 190 55 C206 63, 200 86, 176 86 C159 86, 143 76, 127 84 C108 94, 86 82, 67 88 C51 92, 41 86, 32 82 Z"
      fill="currentColor"
      fillOpacity="0.14"
      strokeWidth="1.75"
    />
    {/* Deep inner spiral whorls */}
    <path d="M48 63 C48 49, 65 43, 75 51 C83 57, 77 69, 67 69 C59 69, 57 61, 63 57" strokeWidth="1.35" />
    <path d="M98 46 C102 32, 123 30, 129 44 C133 54, 121 63, 112 58 C105 55, 107 47, 114 47" strokeWidth="1.4" />
    <path d="M149 65 C155 53, 170 55, 172 67 C172 74, 162 78, 156 73 C153 70, 155 66, 159 66" strokeWidth="1.25" />
    {/* Sweeping tapered "Đao Lửa" (Flaming-Sword Ribbon Tails) */}
    <path
      d="M24 86 C53 90, 76 109, 113 105 C144 101, 169 115, 210 98 C185 121, 148 117, 115 117 C82 117, 51 104, 24 86 Z"
      fill="currentColor"
      fillOpacity="0.18"
      strokeWidth="1.25"
    />
    <path
      d="M44 111 C79 125, 126 131, 180 119 C152 135, 105 137, 62 123 Z"
      fill="currentColor"
      fillOpacity="0.12"
      strokeWidth="1.05"
    />
  </g>
);

const LyTranCloudsSvg: React.FC<{ clipId: string }> = ({ clipId }) => (
  <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <defs>
      <clipPath id={clipId}>
        <circle cx="230" cy="230" r="214" />
      </clipPath>
    </defs>

    {/* Circular Medallion Frame */}
    <circle cx="230" cy="230" r="222" strokeWidth="1.5" />
    <circle cx="230" cy="230" r="214" strokeWidth="0.8" opacity="0.65" />

    <g clipPath={`url(#${clipId})`}>
      {/* Central Radiant Ngọc Minh Châu & Sacred Flame Halo */}
      <g transform="translate(230 230)">
        <circle cx="0" cy="0" r="32" fill="currentColor" fillOpacity="0.15" strokeWidth="1.55" />
        <circle cx="0" cy="0" r="21" strokeWidth="0.95" strokeDasharray="3 3" />
        <path
          d="M0 -13 C8 -13, 12 -4, 8 4 C3 12, -8 9, -9 1 C-10 -5, -4 -8, 0 -4"
          strokeWidth="1.35"
        />
        {/* 12 Radiant Sacred Flame Tongues */}
        {Array.from({ length: 12 }, (_, i) => i * 30).map((deg) => (
          <path
            key={deg}
            d={
              deg % 60 === 0
                ? 'M0 -34 C5 -46, 3 -58, 0 -66 C-3 -58, -5 -46, 0 -34 Z'
                : 'M0 -34 C3.5 -42, 2 -50, 0 -55 C-2 -50, -3.5 -42, 0 -34 Z'
            }
            fill="currentColor"
            fillOpacity={deg % 60 === 0 ? 0.24 : 0.14}
            strokeWidth="0.85"
            transform={`rotate(${deg})`}
          />
        ))}
      </g>

      {/* 5 Flowing Lý–Trần Đao Lửa Clouds circling Ngọc Minh Châu */}
      {[
        { x: 230, y: 98, s: 0.78, r: 0 },
        { x: 102, y: 194, s: 0.7, r: -28 },
        { x: 358, y: 194, s: 0.7, r: 28 },
        { x: 136, y: 344, s: 0.74, r: 16 },
        { x: 324, y: 344, s: 0.74, r: -16 },
      ].map((c, idx) => (
        <g
          key={idx}
          transform={`translate(${c.x} ${c.y}) rotate(${c.r}) scale(${c.s}) translate(-110 -70)`}
        >
          <LyTranCloudMotif />
        </g>
      ))}
    </g>
  </g>
);

/* ========================================================================== */
/* 06. RỪNG TRÚC QUÂN TỬ (SEGMENTED BAMBOO, CALLIGRAPHIC LEAVES & THÁI HỒ)   */
/* ========================================================================== */

const BambooCulm: React.FC<{
  xBase: number;
  xTop: number;
  width: number;
  nodesY: number[];
  opacity?: number;
}> = ({ xBase, xTop, width, nodesY, opacity = 1 }) => {
  const yStart = 432;
  const yEnd = 16;
  const interpX = (y: number) => xBase + ((xTop - xBase) * (yStart - y)) / (yStart - yEnd);
  const segYs = [yStart, ...nodesY, yEnd];

  return (
    <g opacity={opacity} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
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
              fillOpacity="0.18"
              strokeWidth="1.25"
            />
            <line
              x1={x1 - hw * 0.35}
              y1={y1 - 4}
              x2={x2 - hw * 0.32}
              y2={y2 + 4}
              strokeWidth="0.75"
              opacity="0.45"
            />
          </g>
        );
      })}
      {/* Flared Double-Ring Bamboo Nodes (Mắt trúc đặc trưng) */}
      {nodesY.map((ny, i) => {
        const nx = interpX(ny);
        const nw = width * 0.8;
        return (
          <g key={`n-${i}`}>
            <path
              d={`M${nx - nw} ${ny} C${nx - nw * 0.4} ${ny + 2.5}, ${nx + nw * 0.4} ${ny + 2.5}, ${nx + nw} ${ny - 1}`}
              strokeWidth="2.1"
            />
            <path
              d={`M${nx - nw * 0.85} ${ny - 3.5} C${nx} ${ny - 1.5}, ${nx + nw * 0.5} ${ny - 2}, ${nx + nw * 0.85} ${ny - 4}`}
              strokeWidth="1.05"
            />
          </g>
        );
      })}
    </g>
  );
};

const BambooGroveSvg: React.FC<{ clipId: string }> = ({ clipId }) => (
  <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <defs>
      <clipPath id={clipId}>
        <circle cx="230" cy="230" r="214" />
      </clipPath>
    </defs>

    {/* Circular Medallion Frame */}
    <circle cx="230" cy="230" r="222" strokeWidth="1.5" />
    <circle cx="230" cy="230" r="214" strokeWidth="0.8" opacity="0.65" />

    <g clipPath={`url(#${clipId})`}>
      {/* Soft drifting heritage mist behind bamboo */}
      <path
        d="M18 190 C92 174, 168 202, 248 186 C324 172, 384 192, 444 182"
        strokeWidth="1"
        opacity="0.35"
      />
      <path
        d="M28 292 C106 278, 184 304, 268 288 C338 276, 392 292, 438 284"
        strokeWidth="0.95"
        opacity="0.32"
      />

      {/* Distant misty bamboo stalks */}
      <BambooCulm xBase={84} xTop={104} width={5.5} nodesY={[342, 256, 172, 92]} opacity={0.35} />
      <BambooCulm xBase={212} xTop={224} width={5.5} nodesY={[352, 268, 182, 102]} opacity={0.34} />
      <BambooCulm xBase={378} xTop={356} width={5.5} nodesY={[346, 260, 176, 96]} opacity={0.35} />

      {/* Foreground bold segmented bamboo stalks */}
      <BambooCulm xBase={128} xTop={154} width={11.5} nodesY={[348, 260, 174, 92]} />
      <BambooCulm xBase={176} xTop={166} width={8.5} nodesY={[364, 280, 196, 114]} opacity={0.85} />
      <BambooCulm xBase={268} xTop={292} width={12} nodesY={[338, 250, 164, 84]} />
      <BambooCulm xBase={326} xTop={346} width={8.5} nodesY={[354, 272, 186, 108]} opacity={0.82} />

      {/* Angled shoots emerging from bamboo nodes */}
      <path
        d="M144 174 C170 152, 200 136, 236 126 M138 260 C108 240, 78 230, 46 226 M170 196 C144 180, 118 170, 86 168 M282 164 C316 144, 350 130, 390 124 M276 250 C244 230, 212 220, 176 218 M336 272 C366 254, 396 246, 428 246 M288 84 C256 66, 224 56, 190 56"
        strokeWidth="1.45"
      />

      {/* Calligraphic lanceolate bamboo leaf clusters (Lá trúc chữ Nhân / Cá) */}
      {[
        'M154 166 C180 134, 214 116, 256 108 C224 134, 190 154, 154 166 Z',
        'M160 172 C196 160, 234 164, 270 184 C232 188, 194 184, 160 172 Z',
        'M184 150 C208 118, 238 98, 272 88 C248 116, 218 138, 184 150 Z',
        'M134 256 C102 230, 68 218, 30 216 C64 238, 98 250, 134 256 Z',
        'M130 262 C96 256, 64 264, 36 282 C70 280, 102 274, 130 262 Z',
        'M166 194 C134 172, 100 162, 62 162 C96 182, 132 192, 166 194 Z',
        'M160 198 C130 196, 100 206, 76 226 C106 220, 136 212, 160 198 Z',
        'M286 160 C320 130, 358 114, 404 106 C370 134, 328 152, 286 160 Z',
        'M290 168 C328 162, 368 172, 406 194 C366 196, 326 186, 290 168 Z',
        'M318 144 C344 112, 376 94, 416 84 C386 112, 354 132, 318 144 Z',
        'M272 246 C236 222, 200 214, 158 216 C196 236, 234 246, 272 246 Z',
        'M268 254 C236 250, 204 260, 174 278 C208 276, 240 268, 268 254 Z',
        'M340 268 C374 246, 406 238, 444 238 C410 258, 376 268, 340 268 Z',
        'M342 274 C374 274, 404 286, 430 306 C398 300, 368 290, 342 274 Z',
        'M284 84 C252 62, 218 52, 180 54 C214 74, 250 82, 284 84 Z',
        'M280 90 C250 86, 222 94, 196 110 C226 108, 254 102, 280 90 Z',
      ].map((leaf, i) => (
        <path
          key={i}
          d={leaf}
          fill="currentColor"
          fillOpacity={i % 3 === 0 ? 0.36 : i % 3 === 1 ? 0.26 : 0.18}
          stroke="none"
        />
      ))}

      {/* Sculpted Perforated Thái Hồ Scholar's Rock & Wild Orchid Blades at Base */}
      <path
        d="M52 444 C64 398, 96 372, 134 380 C156 352, 196 344, 226 372 C258 354, 302 362, 334 384 C368 380, 396 398, 416 444 Z"
        fill="currentColor"
        fillOpacity="0.16"
        strokeWidth="1.45"
      />
      {/* Natural Thái Hồ stone hollows */}
      <ellipse cx="186" cy="396" rx="14" ry="9" fill="currentColor" fillOpacity="0.06" strokeWidth="1.1" />
      <ellipse cx="272" cy="406" rx="10" ry="6.5" fill="currentColor" fillOpacity="0.06" strokeWidth="1" />
      <path
        d="M100 412 C114 396, 134 394, 152 406 M246 396 C268 384, 290 386, 308 402 M348 412 C366 404, 382 406, 396 418"
        strokeWidth="1"
        opacity="0.62"
      />
      {/* Graceful arching wild orchid grass (Cỏ lan) */}
      <path
        d="M92 432 C82 396, 64 374, 42 360 M102 432 C104 398, 116 376, 134 362 M356 432 C370 398, 390 378, 416 370 M346 432 C340 400, 328 380, 310 368"
        strokeWidth="1.3"
      />
    </g>
  </g>
);

/* ========================================================================== */
/* 07. TRANH SƠN THỦY (KARST PEAKS, WATERFALL, ĐÌNH MÁI ĐAO, PINE & BOAT)    */
/* ========================================================================== */

const LandscapeInkSvg: React.FC<{ clipId: string }> = ({ clipId }) => (
  <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <defs>
      <clipPath id={clipId}>
        <circle cx="230" cy="230" r="214" />
      </clipPath>
    </defs>

    {/* Circular Medallion Frame */}
    <circle cx="230" cy="230" r="222" strokeWidth="1.5" />
    <circle cx="230" cy="230" r="214" strokeWidth="0.8" opacity="0.65" />

    <g clipPath={`url(#${clipId})`}>
      {/* Misty Moon & Distant Flock of Birds */}
      <circle cx="348" cy="96" r="26" fill="currentColor" fillOpacity="0.12" strokeWidth="1.15" />
      <path
        d="M254 96 Q262 90 270 96 Q278 90 286 96 M276 112 Q282 107 288 112 Q294 107 300 112 M228 110 Q234 105 240 110 Q246 105 252 110"
        strokeWidth="1.2"
      />

      {/* Far Towering Limestone Karst Mountains (Núi non trùng điệp) */}
      <path
        d="M8 282 C36 220, 62 146, 98 112 C118 92, 138 122, 156 162 C178 126, 204 78, 232 94 C262 110, 280 176, 308 178 C338 180, 362 122, 394 140 C422 156, 444 210, 456 254 V296 H8 Z"
        fill="currentColor"
        fillOpacity="0.12"
        strokeWidth="1.35"
      />
      {/* Traditional Axe-Cut Ink Mountain Ridge Shading */}
      <path
        d="M98 112 C106 154, 120 190, 136 226 M86 144 C92 174, 100 198, 110 222 M232 94 C236 136, 248 176, 266 212 M214 128 C218 160, 226 188, 238 214 M394 140 C386 174, 376 206, 364 236 M410 166 C404 194, 396 218, 386 240"
        strokeWidth="0.95"
        opacity="0.55"
      />

      {/* Cascading Multi-Stream Mountain Waterfall (Thác nước đổ xuống khe núi) */}
      <path
        d="M174 174 C172 204, 176 232, 172 272 M180 174 C179 206, 183 234, 181 272 M186 176 C186 206, 189 234, 189 270"
        strokeWidth="1.25"
        opacity="0.72"
        strokeDasharray="6 3"
      />
      <path
        d="M158 274 C166 266, 176 266, 182 272 C188 266, 198 268, 202 276"
        strokeWidth="1.1"
        opacity="0.65"
      />

      {/* Mid-ground Rocky Terraces & Hills */}
      <path
        d="M14 316 C64 264, 114 214, 166 224 C212 232, 240 278, 288 268 C332 260, 374 220, 420 256 C438 270, 448 286, 456 304 V328 H14 Z"
        fill="currentColor"
        fillOpacity="0.16"
        strokeWidth="1.4"
      />

      {/* Authentic 2-Tier Vietnamese Ancestral Pavilion (Đình mái đao cong cổ kính) */}
      <g transform="translate(274 184)">
        <rect x="6" y="54" width="68" height="7" fill="currentColor" fillOpacity="0.3" strokeWidth="1.1" />
        <path d="M16 54 V35 M32 54 V35 M48 54 V35 M64 54 V35 M14 48 H66 M14 44 H66" strokeWidth="1.35" />
        {/* Lower sweeping curved dragon-eave roof */}
        <path
          d="M0 35 C18 33, 28 28, 40 22 C52 28, 62 33, 80 35 C72 39, 64 38, 56 36 H24 C16 38, 8 39, 0 35 Z"
          fill="currentColor"
          fillOpacity="0.36"
          strokeWidth="1.3"
        />
        {/* Upper curved roof tier & spire */}
        <path
          d="M12 22 C24 20, 32 14, 40 6 C48 14, 56 20, 68 22 C60 25, 52 24, 46 23 H34 C28 24, 20 25, 12 22 Z"
          fill="currentColor"
          fillOpacity="0.3"
          strokeWidth="1.2"
        />
        <line x1="40" y1="0" x2="40" y2="7" strokeWidth="1.35" />
      </g>

      {/* Ancient Gnarled Pine Tree on Foreground Left Cliff */}
      <path
        d="M14 378 C42 342, 76 322, 122 332 V394 H14 Z"
        fill="currentColor"
        fillOpacity="0.22"
        strokeWidth="1.3"
      />
      <path
        d="M74 336 C70 306, 86 278, 76 248 C72 232, 88 216, 114 212"
        strokeWidth="3.8"
      />
      <path d="M78 270 C98 262, 116 262, 138 256 M74 288 C58 282, 46 282, 34 286" strokeWidth="2.1" />
      {[
        [116, 212, 30],
        [82, 226, 24],
        [138, 256, 26],
        [44, 282, 22],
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
                y2={Math.sin(rad) * r * 0.62}
                strokeWidth="1.15"
              />
            );
          })}
          <path d={`M${-r} 0 A${r} ${r * 0.58} 0 0 1 ${r} 0 Z`} fill="currentColor" fillOpacity="0.18" strokeWidth="0.9" />
        </g>
      ))}

      {/* Tranquil Winding River Ripples (Sông phẳng lặng) */}
      <path
        d="M36 352 C116 340, 196 364, 278 350 C344 338, 400 352, 444 344"
        strokeWidth="1.45"
      />
      <path
        d="M76 378 C156 368, 234 390, 316 376 C368 368, 408 378, 434 372"
        strokeWidth="1.15"
        opacity="0.72"
      />
      <path
        d="M128 402 C196 394, 266 408, 342 398"
        strokeWidth="0.95"
        opacity="0.54"
      />

      {/* Detailed Vietnamese Wooden Sampan Boat & Boatman with Conical Hat (Thuyền nan & Nón lá) */}
      <g transform="translate(216 346)">
        <path
          d="M0 14 Q28 28 60 12 L52 21 Q28 32 8 21 Z"
          fill="currentColor"
          fillOpacity="0.42"
          strokeWidth="1.25"
        />
        <path
          d="M24 15 C26 4, 42 4, 44 15 Z"
          fill="currentColor"
          fillOpacity="0.24"
          strokeWidth="1.1"
        />
        <path d="M30 7 V15 M38 7 V15" strokeWidth="0.8" opacity="0.68" />
        <path d="M13 15 L15 4 L20 15 Z" fill="currentColor" fillOpacity="0.48" stroke="none" />
        <path
          d="M8 4 L16 -3 L24 4 Z"
          fill="currentColor"
          fillOpacity="0.65"
          strokeWidth="0.85"
        />
        <line x1="18" y1="8" x2="36" y2="28" strokeWidth="1.25" />
      </g>
    </g>
  </g>
);

/* ========================================================================== */
/* REUSABLE MEDALLION ART RENDERER & WATERMARK LAYER                          */
/* ========================================================================== */

export const WatermarkMedallionArt: React.FC<{
  styleId: Exclude<WatermarkStyleId, 'none'>;
  className?: string;
  style?: React.CSSProperties;
}> = ({ styleId, className = 'w-full h-full', style }) => {
  const uid = useId().replace(/:/g, '');
  const clipId = `wm-clip-${uid}`;
  const washGradId = `wm-wash-${uid}`;

  const renderGraphic = () => {
    switch (styleId) {
      case 'dong-son-drum':
        return <DongSonDrumSvg />;
      case 'vietnam-lotus':
        return <VietnamLotusSvg clipId={clipId} />;
      case 'cranes-pine':
        return <CranesPineSvg clipId={clipId} />;
      case 'longevity-five-bats':
        return <LongevityFiveBatsSvg />;
      case 'ly-tran-clouds':
        return <LyTranCloudsSvg clipId={clipId} />;
      case 'bamboo-grove':
        return <BambooGroveSvg clipId={clipId} />;
      case 'landscape-ink':
        return <LandscapeInkSvg clipId={clipId} />;
      default:
        return null;
    }
  };

  return (
    <svg viewBox="0 0 460 460" aria-hidden="true" className={className} style={style}>
      <defs>
        <radialGradient id={washGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.06" />
          <stop offset="72%" stopColor="currentColor" stopOpacity="0.03" />
          <stop offset="94%" stopColor="currentColor" stopOpacity="0.09" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Soft radial watercolor/ink-wash halo gives clarity to fine archival lines */}
      <circle cx="230" cy="230" r="222" fill={`url(#${washGradId})`} />
      <circle
        cx="230"
        cy="230"
        r="223"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.7"
        strokeDasharray="3 4"
        opacity="0.34"
      />
      {renderGraphic()}
    </svg>
  );
};

export const ChronicleWatermarkLayer: React.FC<WatermarkLayerProps> = ({
  styleId,
  opacity = 12,
  scale = 95,
  color,
}) => {
  const uniqueId = useId();
  if (styleId === 'none') return null;

  const alpha = Math.max(0.02, Math.min(0.4, opacity / 100));
  const scaleFactor = Math.max(0.4, Math.min(1.5, scale / 100));

  return (
    <div
      aria-hidden="true"
      data-watermark-id={uniqueId}
      className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
      style={{
        color: color || 'currentColor',
        opacity: alpha,
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      <WatermarkMedallionArt
        styleId={styleId}
        className="h-auto w-[76%] max-w-[460px] transition-transform duration-200"
        style={{ transform: `scale(${scaleFactor})` }}
      />
    </div>
  );
};
