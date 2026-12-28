import React, { useMemo, useState } from 'react';
import {
  Compass,
  ExternalLink,
  Landmark,
  MapPin,
  Navigation,
  Search,
  Users,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import {
  classifyAllMembersKinship,
  matchesKinshipScope,
  type TimelineKinshipScope,
} from '../utils/statsAnalytics';
import {
  VIETNAM_MAP_REGIONS,
  aggregateClanGeography,
  buildGoogleMapsSearchUrl,
} from '../utils/v54Tools';

interface ClanMapViewProps {
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  clanName: string;
  ancestralHallAddress?: string;
  onSelectProfile: (memberId: string) => void;
}

export const ClanMapView: React.FC<ClanMapViewProps> = ({
  members,
  marriages = [],
  lineageMap = {},
  clanName,
  ancestralHallAddress,
  onSelectProfile,
}) => {
  const [layer, setLayer] = useState<'all' | 'living' | 'burial'>('all');
  const [kinshipScope, setKinshipScope] = useState<TimelineKinshipScope>('clan_family');
  const [selectedRegionKey, setSelectedRegionKey] = useState<string | null>(null);
  const [burialSearch, setBurialSearch] = useState('');

  const kinshipMap = useMemo(
    () => classifyAllMembersKinship(members, marriages, lineageMap),
    [members, marriages, lineageMap]
  );

  const scopedMembers = useMemo(() => {
    if (kinshipScope === 'all_records') return members;
    return members.filter((m) => {
      const k = kinshipMap[m.id];
      return k ? matchesKinshipScope(k.role, kinshipScope) : true;
    });
  }, [members, kinshipMap, kinshipScope]);

  const geo = useMemo(() => aggregateClanGeography(scopedMembers), [scopedMembers]);

  const regionByKey = useMemo(() => {
    const map = new Map(geo.regions.map((r) => [r.point.key, r]));
    return map;
  }, [geo.regions]);

  const activeRegion = useMemo(() => {
    if (selectedRegionKey && regionByKey.has(selectedRegionKey)) {
      return regionByKey.get(selectedRegionKey)!;
    }
    return geo.regions[0] ?? null;
  }, [selectedRegionKey, regionByKey, geo.regions]);

  const filteredBurialSites = useMemo(() => {
    const q = burialSearch.trim().toLowerCase();
    if (!q) return geo.burialSites;
    return geo.burialSites.filter(
      (s) =>
        s.place.toLowerCase().includes(q) ||
        s.regionLabel.toLowerCase().includes(q) ||
        s.members.some((m) => m.fullName.toLowerCase().includes(q))
    );
  }, [geo.burialSites, burialSearch]);

  const totalMappedLiving = useMemo(
    () => geo.regions.reduce((sum, r) => sum + r.livingMembers.length, 0),
    [geo.regions]
  );
  const totalMappedBurials = useMemo(
    () => geo.regions.reduce((sum, r) => sum + r.burialMembers.length, 0),
    [geo.regions]
  );

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#E7E2D8]">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-900">
            Địa lý dòng họ &amp; Tra cứu đường đi tảo mộ
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 tracking-tight">
            Bản đồ phân bố con cháu &amp; Mộ phần
          </h1>
          <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
            Quan sát trực quan nơi sinh sống của con cháu và vị trí các khu mộ phần tổ tiên trên khắp cả nước, hỗ trợ mở chỉ đường Google Maps nhanh trong một chạm.
          </p>
        </div>

        {/* Layer & Kinship Scope Switchers */}
        <div className="flex flex-col items-start md:items-end gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8]">
            {(
              [
                { id: 'all', label: 'Toàn bộ' },
                { id: 'living', label: `Con cháu (${totalMappedLiving})` },
                { id: 'burial', label: `Mộ phần (${totalMappedBurials})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLayer(item.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  layer === item.id
                    ? 'bg-white text-emerald-950 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Phạm vi dòng họ trên bản đồ"
            className="flex flex-wrap items-center gap-1"
          >
            {(
              [
                { id: 'clan_family', label: 'Nội tộc & Dâu/Rể' },
                { id: 'clan_plus_maternal', label: '+ Cháu ngoại' },
                { id: 'clan_plus_close_ext', label: '+ Thông gia' },
                { id: 'all_records', label: 'Toàn sổ' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKinshipScope(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  kinshipScope === opt.id
                    ? 'bg-emerald-900 text-white'
                    : 'bg-white border border-[#E7E2D8] text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Ancestral Hall Spotlight Ribbon */}
      {ancestralHallAddress && (
        <div className="rounded-2xl bg-white border border-emerald-900/25 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-950/[0.06] text-emerald-900 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-emerald-900">Nhà thờ họ / Từ đường {clanName}</p>
              <p className="text-sm font-semibold text-stone-900">{ancestralHallAddress}</p>
            </div>
          </div>
          <a
            href={buildGoogleMapsSearchUrl(ancestralHallAddress)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-4 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chỉ đường Google Maps</span>
          </a>
        </div>
      )}

      {/* Main Interactive Vietnam Map + Region Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Archival SVG Map of Vietnam */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E7E2D8] p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-stone-900">
                Bản đồ phân bố Việt Nam &amp; Hải ngoại
              </h2>
              <p className="text-xs text-stone-500">
                Chạm vào các điểm đánh dấu để xem danh sách con cháu và mộ phần tại địa phương.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-stone-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-800 inline-block" />
                Con cháu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-700 inline-block" />
                Mộ phần
              </span>
            </div>
          </div>

          <div className="relative w-full overflow-hidden rounded-xl bg-[#F7F4EC] border border-[#EFECE4] flex items-center justify-center py-3">
            <svg
              viewBox="0 0 420 680"
              className="w-full max-w-[390px] h-auto select-none"
              role="img"
              aria-label="Bản đồ phân bố dòng họ Đinh Xuân tại Việt Nam"
            >
              {/* Subtle archival grid lines */}
              <g stroke="#E7E2D8" strokeWidth="0.75" strokeDasharray="3 4">
                <line x1="0" y1="170" x2="420" y2="170" />
                <line x1="0" y1="340" x2="420" y2="340" />
                <line x1="0" y1="510" x2="420" y2="510" />
                <line x1="140" y1="0" x2="140" y2="680" />
                <line x1="280" y1="0" x2="280" y2="680" />
              </g>

              {/* Stylized archival silhouette of Vietnam S-shape */}
              <path
                d="M150,46 L192,40 L236,64 L268,108 L254,138 L224,154 L204,182 L194,218 L212,256 L236,294 L268,334 L296,386 L312,442 L308,496 L286,544 L262,576 L232,586 L208,618 L184,644 L164,624 L168,582 L182,554 L204,536 L222,512 L248,476 L252,434 L236,382 L212,334 L182,286 L160,236 L154,186 L132,146 L112,110 L122,74 Z"
                fill="#EAE4D3"
                stroke="#C8BFA9"
                strokeWidth="1.5"
              />

              {/* Hoang Sa & Truong Sa markers (archival sovereignty note) */}
              <g fill="#B6AD97" fontSize="8" fontFamily="serif" textAnchor="middle">
                <circle cx="354" cy="364" r="2.2" />
                <circle cx="362" cy="370" r="1.8" />
                <text x="358" y="384">QĐ. Hoàng Sa</text>
                <circle cx="364" cy="542" r="2.2" />
                <circle cx="372" cy="552" r="1.8" />
                <text x="366" y="568">QĐ. Trường Sa</text>
              </g>

              {/* Overseas island box */}
              <rect
                x="312"
                y="148"
                width="88"
                height="62"
                rx="10"
                fill="#FFFFFF"
                fillOpacity="0.65"
                stroke="#D6CEBE"
                strokeDasharray="3 3"
              />
              <text
                x="356"
                y="164"
                fontSize="8.5"
                fill="#78716C"
                textAnchor="middle"
                fontWeight="600"
              >
                HẢI NGOẠI
              </text>

              {/* Interactive Province Markers */}
              {VIETNAM_MAP_REGIONS.map((pt) => {
                const stat = regionByKey.get(pt.key);
                const count =
                  layer === 'living'
                    ? stat?.livingMembers.length ?? 0
                    : layer === 'burial'
                    ? stat?.burialMembers.length ?? 0
                    : stat?.totalCount ?? 0;

                if (count === 0) {
                  return (
                    <circle
                      key={pt.key}
                      cx={pt.x}
                      cy={pt.y}
                      r={2.5}
                      fill="#C8BFA9"
                      opacity={0.55}
                    />
                  );
                }

                const isSelected = activeRegion?.point.key === pt.key;
                const radius = Math.min(20, Math.max(9, 7 + Math.sqrt(count) * 2.1));
                const fillColor =
                  layer === 'burial'
                    ? '#B45309'
                    : stat && stat.burialMembers.length > stat.livingMembers.length && layer === 'all'
                    ? '#92400E'
                    : '#065F46';

                return (
                  <g
                    key={pt.key}
                    onClick={() => setSelectedRegionKey(pt.key)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={radius + 6}
                        fill={fillColor}
                        opacity={0.18}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={radius}
                      fill={fillColor}
                      stroke="#FFFFFF"
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <text
                      x={pt.x}
                      y={pt.y + 3.5}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#FFFFFF"
                    >
                      {count}
                    </text>
                    <text
                      x={pt.x}
                      y={pt.y + radius + 11}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight={isSelected ? '700' : '500'}
                      fill={isSelected ? '#1C1917' : '#57534E'}
                    >
                      {pt.label.split(' (')[0].split(' /')[0]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
            <span>
              Đã định vị <strong className="text-stone-800">{geo.regions.length}</strong> tỉnh/khu vực
            </span>
            {(geo.unmappedLivingCount > 0 || geo.unmappedBurialCount > 0) && (
              <span>
                Chưa ghi tỉnh/địa danh rõ: {geo.unmappedLivingCount + geo.unmappedBurialCount} hồ sơ
              </span>
            )}
          </div>
        </div>

        {/* Right Side: Selected Region Detail Inspector */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E7E2D8] p-5 flex flex-col gap-4">
          {!activeRegion ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2">
              <Compass className="w-8 h-8 text-stone-300" aria-hidden="true" />
              <p className="font-serif text-base font-semibold text-stone-800">
                Chưa có dữ liệu địa danh tỉnh thành
              </p>
              <p className="text-xs text-stone-500">
                Cập nhật Tỉnh/Thành, Quê quán hoặc Nơi an táng trong hồ sơ để hiển thị trên bản đồ.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#EFECE4]">
                <div>
                  <p className="text-xs text-emerald-900 font-medium">Khu vực đang chọn</p>
                  <h3 className="font-serif text-xl font-semibold text-stone-900 mt-0.5">
                    {activeRegion.point.label}
                  </h3>
                  <p className="text-xs text-stone-500 mt-1 tabular-nums">
                    {activeRegion.livingMembers.length} con cháu đang sinh sống ·{' '}
                    {activeRegion.burialMembers.length} mộ phần ghi nhận
                  </p>
                </div>
                <a
                  href={buildGoogleMapsSearchUrl(activeRegion.point.label)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 rounded-xl border border-[#DCD6CA] text-xs font-medium text-emerald-900 hover:bg-[#FAF8F4] inline-flex items-center gap-1 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bản đồ</span>
                </a>
              </div>

              {/* Region quick chips selector */}
              <div className="flex flex-wrap gap-1.5">
                {geo.regions.slice(0, 8).map((r) => (
                  <button
                    key={r.point.key}
                    type="button"
                    onClick={() => setSelectedRegionKey(r.point.key)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      activeRegion.point.key === r.point.key
                        ? 'bg-emerald-900 text-white'
                        : 'bg-[#FAF8F4] border border-[#E7E2D8] text-stone-700 hover:border-emerald-900/40'
                    }`}
                  >
                    {r.point.label.split(' (')[0].split(' /')[0]} ({r.totalCount})
                  </button>
                ))}
              </div>

              {/* Members in selected region */}
              <div className="flex-1 overflow-y-auto max-h-[380px] space-y-4 pr-1">
                {(layer === 'all' || layer === 'burial') && activeRegion.burialMembers.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mộ phần tổ tiên ({activeRegion.burialMembers.length})</span>
                    </h4>
                    <div className="divide-y divide-[#EFECE4] border border-[#EFECE4] rounded-xl overflow-hidden">
                      {activeRegion.burialMembers.map((m) => {
                        const kInfo = kinshipMap[m.id];
                        return (
                          <div
                            key={m.id}
                            className="p-3 bg-[#FAF8F4]/60 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onSelectProfile(m.id)}
                                className="text-sm font-semibold text-stone-900 hover:text-emerald-900 hover:underline text-left truncate block cursor-pointer"
                              >
                                {m.fullName}
                              </button>
                              <p className="text-xs text-stone-500 truncate">
                                {kInfo?.safeDoiLabel ?? `Đời ${m.generation}`}
                                {kInfo?.safeBranchLabel ? ` · ${kInfo.safeBranchLabel}` : ''}
                                {m.burialPlace ? ` · ${m.burialPlace}` : ''}
                              </p>
                            </div>
                            {m.burialPlace && (
                              <a
                                href={buildGoogleMapsSearchUrl(m.burialPlace)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Mở chỉ đường Google Maps"
                                className="min-h-[32px] px-2.5 rounded-lg border border-emerald-900/20 bg-white text-emerald-900 text-xs font-medium inline-flex items-center gap-1 shrink-0 hover:bg-emerald-50"
                              >
                                <Navigation className="w-3 h-3" aria-hidden="true" />
                                <span>Chỉ đường</span>
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(layer === 'all' || layer === 'living') && activeRegion.livingMembers.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Con cháu đang sinh sống ({activeRegion.livingMembers.length})</span>
                    </h4>
                    <div className="divide-y divide-[#EFECE4] border border-[#EFECE4] rounded-xl overflow-hidden">
                      {activeRegion.livingMembers.map((m) => {
                        const kInfo = kinshipMap[m.id];
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => onSelectProfile(m.id)}
                            className="w-full p-3 text-left hover:bg-[#FAF8F4] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-stone-900 truncate">
                                {m.fullName}
                              </p>
                              <p className="text-xs text-stone-500 truncate">
                                {kInfo?.safeDoiLabel ?? `Đời ${m.generation}`}
                                {kInfo?.safeBranchLabel ? ` · ${kInfo.safeBranchLabel}` : ''}
                                {m.birthYear ? ` · SN ${m.birthYear}` : ''}
                              </p>
                            </div>
                            <span className="text-xs text-emerald-900 font-medium shrink-0">
                              Xem hồ sơ →
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Grouped Burial Grounds Directory with Direct Navigation */}
      <div className="rounded-2xl bg-white border border-[#E7E2D8] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EFECE4]">
          <div>
            <h2 className="font-serif text-lg font-semibold text-stone-900">
              Danh mục Khu mộ phần &amp; Chỉ đường tảo mộ ({filteredBurialSites.length} địa điểm)
            </h2>
            <p className="text-xs text-stone-500">
              Gom nhóm các phần mộ theo nghĩa trang / khu vực để con cháu ở xa dễ tìm đường khi về giỗ chạp, Thanh Minh.
            </p>
          </div>
          <div className="relative sm:w-72">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={burialSearch}
              onChange={(e) => setBurialSearch(e.target.value)}
              placeholder="Tìm nghĩa trang, tên cụ, tỉnh thành..."
              className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900 focus:outline-none focus:border-emerald-900"
            />
          </div>
        </div>

        {filteredBurialSites.length === 0 ? (
          <p className="text-sm text-stone-500 py-6 text-center">
            Chưa có địa điểm an táng nào khớp từ khóa tìm kiếm.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredBurialSites.map((site) => (
              <div
                key={site.place}
                className="rounded-xl border border-[#E7E2D8] bg-[#FAF8F4]/70 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-medium text-sm text-stone-900 leading-snug">
                      {site.place}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-amber-800 shrink-0 tabular-nums">
                      {site.members.length} mộ
                    </span>
                  </div>
                  <p className="text-xs text-stone-500">{site.regionLabel}</p>
                  <div className="pt-1 flex flex-wrap gap-1.5">
                    {site.members.slice(0, 5).map((m) => {
                      const kInfo = kinshipMap[m.id];
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onSelectProfile(m.id)}
                          className="text-xs text-emerald-900 hover:underline cursor-pointer"
                        >
                          {m.fullName} ({kInfo?.safeDoiLabel ?? `Đ.${m.generation}`})
                        </button>
                      );
                    })}
                    {site.members.length > 5 && (
                      <span className="text-xs text-stone-400">
                        +{site.members.length - 5} vị khác
                      </span>
                    )}
                  </div>
                </div>

                <a
                  href={site.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 rounded-lg bg-white border border-emerald-900/25 text-emerald-950 text-xs font-medium hover:bg-emerald-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Navigation className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                  <span>Mở chỉ đường Google Maps</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
