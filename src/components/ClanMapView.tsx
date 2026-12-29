import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Compass,
  Crosshair,
  ExternalLink,
  Globe,
  Landmark,
  Map as MapIcon,
  MapPin,
  Navigation,
  Route,
  Satellite,
  Search,
  Share2,
  Square,
  Users,
  X,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import {
  classifyAllMembersKinship,
  matchesKinshipScope,
  type TimelineKinshipScope,
} from '../utils/statsAnalytics';
import {
  type AdminDivisionStandard,
  type GroupedCemeterySite,
  type LivingAreaPin,
  aggregateEnhancedClanMap,
  buildMultiStopMapsRouteUrl,
  buildZaloBurialShareText,
  extractBurialGeoMeta,
  formatBurialPlaceWithPin,
  formatCleanLocationLabel,
  parseLivingLocationMeta,
} from '../utils/clanMapGeo';
import { formatLunarDateLabel } from '../utils/x4Tools';
import {
  ClanLeafletMap,
  type ClanMapLayer,
  type MapBasemapStyle,
  type MapFocusRequest,
} from './ClanLeafletMap';
import {
  LocationPinPickerModal,
  type LocationPickerConfirmResult,
} from './LocationPinPickerModal';

interface ClanMapViewProps {
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  clanName: string;
  ancestralHallAddress?: string;
  onSelectProfile: (memberId: string) => void;
  canEditMember?: (memberId: string) => boolean;
  onUpdateMember?: (updated: Member) => Promise<void> | void;
}

type DesktopRightTab = 'provinces' | 'detail' | 'cemeteries' | 'unmapped';
type MobileSectionTab = 'map' | 'provinces' | 'cemeteries' | 'unmapped';

type ActiveLocationPicker =
  | { mode: 'living'; member: Member }
  | { mode: 'burial'; member: Member }
  | { mode: 'cemetery_batch'; site: GroupedCemeterySite };

export const ClanMapView: React.FC<ClanMapViewProps> = ({
  members,
  marriages = [],
  lineageMap = {},
  clanName,
  ancestralHallAddress,
  onSelectProfile,
  canEditMember,
  onUpdateMember,
}) => {
  const [layer, setLayer] = useState<ClanMapLayer>('all');
  const [standard, setStandard] = useState<AdminDivisionStandard>('vn_2025');
  const [basemap, setBasemap] = useState<MapBasemapStyle>('administrative');
  const [kinshipScope, setKinshipScope] = useState<TimelineKinshipScope>('clan_family');
  const [generationRange, setGenerationRange] = useState<'all' | 'early' | 'modern'>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');

  const [selectedRegionKey, setSelectedRegionKey] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<DesktopRightTab>('detail');
  const [mobileTab, setMobileTab] = useState<MobileSectionTab>('map');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [unmappedFilter, setUnmappedFilter] = useState<'all' | 'living' | 'burial'>('all');
  const [focusRequest, setFocusRequest] = useState<MapFocusRequest | null>(null);
  const [selectedRouteSiteKeys, setSelectedRouteSiteKeys] = useState<string[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Unified Interactive Map Pinning Modal state (living / burial / cemetery_batch)
  const [locationPicker, setLocationPicker] = useState<ActiveLocationPicker | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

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

  const availableBranches = useMemo(() => {
    const set = new Set<string>();
    for (const m of scopedMembers) {
      const b = (m.branch || '').trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [scopedMembers]);

  const geo = useMemo(
    () =>
      aggregateEnhancedClanMap({
        members: scopedMembers,
        standard,
        ancestralHallAddress,
        lineageMap,
        generationRange,
        branchFilter,
      }),
    [scopedMembers, standard, ancestralHallAddress, lineageMap, generationRange, branchFilter]
  );

  const regionByKey = useMemo(
    () => new Map(geo.allRegions.map((r) => [r.unit.key, r])),
    [geo.allRegions]
  );

  const activeRegion = useMemo(() => {
    if (selectedRegionKey && regionByKey.has(selectedRegionKey)) {
      return regionByKey.get(selectedRegionKey)!;
    }
    return geo.domesticRegions[0] ?? geo.allRegions[0] ?? null;
  }, [selectedRegionKey, regionByKey, geo.domesticRegions, geo.allRegions]);

  const ancestralHallMeta = useMemo(
    () => (ancestralHallAddress ? extractBurialGeoMeta(ancestralHallAddress) : null),
    [ancestralHallAddress]
  );

  // Filtered lists inside inspector
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredRegions = useMemo(() => {
    if (!normalizedSearch) return geo.allRegions;
    return geo.allRegions.filter(
      (r) =>
        r.unit.label.toLowerCase().includes(normalizedSearch) ||
        r.legacySubLabels.some((l) => l.toLowerCase().includes(normalizedSearch)) ||
        r.livingMembers.some((m) => m.fullName.toLowerCase().includes(normalizedSearch)) ||
        r.burialMembers.some((m) => m.fullName.toLowerCase().includes(normalizedSearch))
    );
  }, [geo.allRegions, normalizedSearch]);

  const filteredCemeteries = useMemo(() => {
    if (!normalizedSearch) return geo.cemeteryGroups;
    return geo.cemeteryGroups.filter(
      (s) =>
        s.displayName.toLowerCase().includes(normalizedSearch) ||
        s.regionLabel.toLowerCase().includes(normalizedSearch) ||
        (s.legacyRegionLabel ?? '').toLowerCase().includes(normalizedSearch) ||
        s.members.some((item) => item.member.fullName.toLowerCase().includes(normalizedSearch))
    );
  }, [geo.cemeteryGroups, normalizedSearch]);

  const filteredUnmapped = useMemo(() => {
    const byKind =
      unmappedFilter === 'all'
        ? geo.unmappedMembers
        : geo.unmappedMembers.filter((u) => u.kind === unmappedFilter);
    if (!normalizedSearch) return byKind;
    return byKind.filter(
      (u) =>
        u.member.fullName.toLowerCase().includes(normalizedSearch) ||
        u.reason.toLowerCase().includes(normalizedSearch)
    );
  }, [geo.unmappedMembers, unmappedFilter, normalizedSearch]);

  const unmappedLivingCount = useMemo(
    () => geo.unmappedMembers.filter((u) => u.kind === 'living').length,
    [geo.unmappedMembers]
  );
  const unmappedBurialCount = useMemo(
    () => geo.unmappedMembers.filter((u) => u.kind === 'burial').length,
    [geo.unmappedMembers]
  );

  // Selected cemeteries for Multi-Stop Tảo Mộ Route
  const selectedRouteSites = useMemo(() => {
    const keySet = new Set(selectedRouteSiteKeys);
    return geo.cemeteryGroups.filter((s) => keySet.has(s.groupKey));
  }, [geo.cemeteryGroups, selectedRouteSiteKeys]);

  const multiStopRouteUrl = useMemo(
    () =>
      buildMultiStopMapsRouteUrl(
        selectedRouteSites.map((s) => ({
          placeName: `${s.displayName}, ${s.regionLabel}`,
          lat: s.hasExactCoords ? s.lat : null,
          lng: s.hasExactCoords ? s.lng : null,
        }))
      ),
    [selectedRouteSites]
  );

  const flyToPoint = (lat: number, lng: number, zoom: number) => {
    setFocusRequest({ lat, lng, zoom, nonce: Date.now() + Math.random() });
  };

  const handleSelectRegion = (regionKey: string, openSheetOnMobile = true) => {
    setSelectedRegionKey(regionKey);
    setRightTab('detail');
    const reg = regionByKey.get(regionKey);
    if (reg && reg.unit.macroRegion !== 'nuoc_ngoai') {
      flyToPoint(reg.unit.lat, reg.unit.lng, 8);
    }
    if (openSheetOnMobile) {
      setMobileSheetOpen(true);
    }
  };

  const handleInspectCemeteryOnSatellite = (site: GroupedCemeterySite) => {
    if (site.lat !== null && site.lng !== null) {
      setBasemap('satellite');
      setLayer('burial');
      setMobileTab('map');
      setMobileSheetOpen(false);
      flyToPoint(site.lat, site.lng, site.hasExactCoords ? 16 : 11);
      if (site.regionKey) setSelectedRegionKey(site.regionKey);
      showToast(
        site.hasExactCoords
          ? `Đang soi ảnh vệ tinh vị trí GPS: ${site.displayName}`
          : `Đang phóng tới khu vực ${site.regionLabel} (chưa có tọa độ GPS cụ thể)`
      );
    }
  };

  const handleToggleRouteSite = (groupKey: string) => {
    setSelectedRouteSiteKeys((prev) => {
      if (prev.includes(groupKey)) return prev.filter((k) => k !== groupKey);
      if (prev.length >= 9) {
        showToast('Google Maps hỗ trợ tối đa 9 điểm dừng trong 1 lộ trình.');
        return prev;
      }
      return [...prev, groupKey];
    });
  };

  const handleShareZalo = async (shareText: string, label: string) => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: label, text: shareText });
        return;
      }
    } catch {
      // User dismissed native share sheet or unsupported -> fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(`Đã sao chép vị trí "${label}" — sẵn sàng dán vào Zalo!`);
    } catch {
      showToast('Không thể tự sao chép, vui lòng mở link Google Maps để chia sẻ.');
    }
  };

  const openLivingPinModal = (member: Member) => {
    setLocationPicker({ mode: 'living', member });
  };

  const openGpsPinModal = (member: Member) => {
    setLocationPicker({ mode: 'burial', member });
  };

  const openBatchCemeteryPinModal = (site: GroupedCemeterySite) => {
    setLocationPicker({ mode: 'cemetery_batch', site });
  };

  const handleSelectLivingAreaPin = (pin: LivingAreaPin) => {
    flyToPoint(pin.lat, pin.lng, 11);
    showToast(`Khu vực ${pin.label} (${pin.members.length} con cháu)`);
  };

  const handleConfirmLocationPicker = async (result: LocationPickerConfirmResult) => {
    if (!locationPicker || !onUpdateMember) return;
    setSavingPin(true);
    try {
      if (locationPicker.mode === 'living') {
        const target = locationPicker.member;
        await onUpdateMember({
          ...target,
          province: result.formattedValue,
        });
        setLocationPicker(null);
        showToast(
          `Đã cập nhật nơi sinh sống của ${target.fullName}: ${formatCleanLocationLabel(result.formattedValue)}`
        );
        if (result.lat !== null && result.lng !== null) {
          setLayer((prev) => (prev === 'burial' ? 'all' : prev));
          flyToPoint(result.lat, result.lng, 11);
        }
      } else if (locationPicker.mode === 'burial') {
        const target = locationPicker.member;
        await onUpdateMember({
          ...target,
          burialPlace: result.formattedValue,
        });
        const savedMeta = extractBurialGeoMeta(result.formattedValue);
        setLocationPicker(null);
        showToast(`Đã lưu vị trí mộ phần của ${target.fullName}.`);
        if (savedMeta.lat !== null && savedMeta.lng !== null) {
          setBasemap('satellite');
          setLayer('burial');
          flyToPoint(savedMeta.lat, savedMeta.lng, 16);
        }
      } else {
        // Batch Cemetery Pinning
        const site = locationPicker.site;
        const preserveExisting = result.preserveExistingPins !== false;
        let updatedCount = 0;
        let skippedCount = 0;

        for (const item of site.members) {
          if (!canPinGraveFor(item.member.id)) {
            skippedCount += 1;
            continue;
          }
          if (preserveExisting && item.geo.hasDirectPin) {
            skippedCount += 1;
            continue;
          }
          const updatedBurial = formatBurialPlaceWithPin({
            existingBurialPlace: item.member.burialPlace,
            customPlaceName: result.placeName || item.geo.placeName || site.displayName,
            lat: result.lat ?? undefined,
            lng: result.lng ?? undefined,
            mapsLink: result.mapsLink || undefined,
          });
          await onUpdateMember({
            ...item.member,
            burialPlace: updatedBurial,
          });
          updatedCount += 1;
        }

        setLocationPicker(null);
        showToast(
          updatedCount > 0
            ? `Đã gắn GPS cho ${updatedCount} phần mộ tại "${site.displayName}"${skippedCount > 0 ? ` (giữ nguyên ${skippedCount} mộ)` : ''}.`
            : `Không có phần mộ nào cần ghi đè tại "${site.displayName}".`
        );
        if (result.lat !== null && result.lng !== null) {
          setBasemap('satellite');
          setLayer('burial');
          flyToPoint(result.lat, result.lng, 16);
        }
      }
    } finally {
      setSavingPin(false);
    }
  };

  const canPinGraveFor = (memberId: string) =>
    Boolean(onUpdateMember && (!canEditMember || canEditMember(memberId)));

  // Reusable Region Detail Content (used in both PC right drawer and Mobile Bottom Sheet)
  const renderRegionDetailBody = () => {
    if (!activeRegion) {
      return (
        <div className="py-12 px-6 text-center space-y-2">
          <Compass className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
          <p className="font-serif text-base font-semibold text-stone-800">
            Chưa có dữ liệu địa danh tỉnh thành
          </p>
          <p className="text-xs text-stone-500">
            Cập nhật Tỉnh/Thành, Quê quán hoặc Nơi an táng trong hồ sơ để hiển thị trên bản đồ.
          </p>
        </div>
      );
    }

    const regionMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeRegion.unit.label + (activeRegion.unit.macroRegion === 'nuoc_ngoai' ? '' : ', Việt Nam'))}`;

    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#EFECE4]">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-emerald-900 font-medium">
              <span>
                {activeRegion.unit.macroRegion === 'nuoc_ngoai'
                  ? 'Cộng đồng Hải ngoại'
                  : standard === 'vn_2025'
                  ? 'Địa giới mới 2025 (34 tỉnh/TP)'
                  : 'Địa danh gốc trong hồ sơ'}
              </span>
              {activeRegion.unit.key === geo.originUnit.key && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-800 font-semibold">★ Quê tổ dòng họ</span>
                </>
              )}
            </div>
            <h3 className="font-serif text-xl font-semibold text-stone-900 mt-0.5 truncate">
              {activeRegion.unit.label}
            </h3>
            <p className="text-xs text-stone-500 mt-1 tabular-nums">
              {activeRegion.livingMembers.length} con cháu · {activeRegion.burialMembers.length} mộ phần
              {activeRegion.pinnedBurialCount > 0 ? ` · ${activeRegion.pinnedBurialCount} mộ có GPS` : ''}
            </p>
            {standard === 'vn_2025' && activeRegion.legacySubLabels.length > 0 && (
              <p className="text-[11.5px] text-stone-500 mt-1 leading-snug">
                Ghi nhận địa danh gốc trong hồ sơ:{' '}
                <span className="text-stone-700 font-medium">
                  {activeRegion.legacySubLabels.join(', ')}
                </span>
              </p>
            )}
          </div>
          <a
            href={regionMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[36px] px-3 rounded-xl border border-[#DCD6CA] text-xs font-medium text-emerald-900 hover:bg-[#FAF8F4] inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mở Maps</span>
          </a>
        </div>

        {/* Burial Members in Selected Region */}
        {(layer === 'all' || layer === 'burial' || layer === 'migration') &&
          activeRegion.burialMembers.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mộ phần tổ tiên ({activeRegion.burialMembers.length})</span>
              </h4>
              <div className="divide-y divide-[#EFECE4] border border-[#EFECE4] rounded-xl overflow-hidden">
                {activeRegion.burialMembers.map((m) => {
                  const kInfo = kinshipMap[m.id];
                  const meta = extractBurialGeoMeta(m.burialPlace);
                  const lunar = formatLunarDateLabel(m.lunarMemorialDate, Boolean(m.isLunarLeapDeath));
                  const editable = canPinGraveFor(m.id);

                  return (
                    <div key={m.id} className="p-3 bg-[#FAF8F4]/55 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectProfile(m.id)}
                            className="text-sm font-semibold text-stone-900 hover:text-emerald-900 hover:underline text-left truncate block cursor-pointer"
                          >
                            {m.fullName}
                          </button>
                          <p className="text-xs text-stone-500 mt-0.5 leading-snug">
                            {kInfo?.safeDoiLabel ?? `Đời ${m.generation}`}
                            {lunar ? ` · Giỗ ${lunar}` : ''}
                            {meta.hasExactCoords ? ' · Có GPS chuẩn' : ''}
                          </p>
                          <p className="text-xs text-stone-600 mt-0.5 line-clamp-2">
                            {meta.placeName || 'Chưa ghi tên nghĩa trang cụ thể'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {meta.mapsUrl && (
                          <a
                            href={meta.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-2.5 rounded-lg bg-emerald-900 text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-emerald-800 whitespace-nowrap"
                          >
                            <Navigation className="w-3 h-3" aria-hidden="true" />
                            <span>Chỉ đường</span>
                          </a>
                        )}
                        {meta.hasExactCoords && meta.lat !== null && meta.lng !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              setBasemap('satellite');
                              setLayer('burial');
                              setMobileSheetOpen(false);
                              flyToPoint(meta.lat!, meta.lng!, 17);
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-stone-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-[#FAF8F4] cursor-pointer whitespace-nowrap"
                          >
                            <Satellite className="w-3 h-3" aria-hidden="true" />
                            <span>Soi vệ tinh</span>
                          </button>
                        )}
                        {meta.mapsUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              handleShareZalo(
                                buildZaloBurialShareText({
                                  clanName,
                                  title: `Phần mộ ${m.fullName} (${kInfo?.safeDoiLabel ?? `Đời ${m.generation}`}${lunar ? ` · Giỗ ${lunar}` : ''})`,
                                  placeName: meta.placeName || activeRegion.unit.label,
                                  regionLabel: activeRegion.unit.label,
                                  mapsUrl: meta.mapsUrl,
                                }),
                                m.fullName
                              )
                            }
                            className="min-h-[34px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-stone-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-[#FAF8F4] cursor-pointer whitespace-nowrap"
                          >
                            <Share2 className="w-3 h-3" aria-hidden="true" />
                            <span>Zalo</span>
                          </button>
                        )}
                        {editable && (
                          <button
                            type="button"
                            onClick={() => openGpsPinModal(m)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-amber-800/30 bg-amber-50/70 text-amber-950 text-xs font-medium inline-flex items-center gap-1 hover:bg-amber-100/70 cursor-pointer whitespace-nowrap"
                          >
                            <Crosshair className="w-3 h-3" aria-hidden="true" />
                            <span>{meta.hasDirectPin ? 'Sửa GPS' : 'Ghim GPS'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        {/* Living Descendants in Selected Region */}
        {(layer === 'all' || layer === 'living' || layer === 'migration') &&
          activeRegion.livingMembers.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Con cháu đang sinh sống ({activeRegion.livingMembers.length})</span>
              </h4>
              <div className="divide-y divide-[#EFECE4] border border-[#EFECE4] rounded-xl overflow-hidden">
                {activeRegion.livingMembers.map((m) => {
                  const kInfo = kinshipMap[m.id];
                  const livingMeta = parseLivingLocationMeta(m.province);
                  const editable = canPinGraveFor(m.id);
                  return (
                    <div
                      key={m.id}
                      className="min-h-[54px] px-3 py-2.5 bg-white hover:bg-[#FAF8F4] flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProfile(m.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-sm font-medium text-stone-900 hover:text-emerald-900 truncate">
                          {m.fullName}
                        </p>
                        <p className="text-xs text-stone-500 truncate">
                          {kInfo?.safeDoiLabel ?? `Đời ${m.generation}`}
                          {kInfo?.safeBranchLabel ? ` · ${kInfo.safeBranchLabel}` : ''}
                          {m.birthYear ? ` · SN ${m.birthYear}` : ''}
                          {livingMeta.displayLabel ? ` · ${livingMeta.displayLabel}` : ''}
                          {livingMeta.hasCustomCoords ? ' · Đã chấm vị trí' : ''}
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {editable && (
                          <button
                            type="button"
                            onClick={() => openLivingPinModal(m)}
                            title="Sửa Phường/Xã hoặc chấm lại vị trí sinh sống trên bản đồ"
                            className="min-h-[32px] px-2.5 rounded-lg border border-emerald-900/25 bg-emerald-950/[0.04] text-emerald-950 text-[11px] font-medium hover:bg-emerald-950/10 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>Sửa vị trí</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectProfile(m.id)}
                          className="text-xs text-emerald-900 font-medium hover:underline cursor-pointer whitespace-nowrap px-1"
                        >
                          Hồ sơ →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
      </div>
    );
  };

  // Reusable Full Province List (NO 8-item truncation!)
  const renderProvinceListBody = () => (
    <div className="space-y-2">
      {filteredRegions.length === 0 ? (
        <p className="text-xs text-stone-500 text-center py-8">
          Không tìm thấy tỉnh/thành hoặc thành viên phù hợp.
        </p>
      ) : (
        <div className="divide-y divide-[#EFECE4] border border-[#EFECE4] rounded-xl overflow-hidden">
          {filteredRegions.map((r) => {
            const isActive = activeRegion?.unit.key === r.unit.key;
            return (
              <button
                key={r.unit.key}
                type="button"
                onClick={() => {
                  handleSelectRegion(r.unit.key, true);
                  if (mobileTab === 'provinces') {
                    setMobileTab('map');
                    setMobileSheetOpen(true);
                  }
                }}
                className={`w-full min-h-[54px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  isActive ? 'bg-emerald-950/[0.06]' : 'bg-white hover:bg-[#FAF8F4]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-stone-900 truncate">
                      {r.unit.label}
                    </span>
                    {r.unit.key === geo.originUnit.key && (
                      <span className="text-[11px] text-amber-800 font-medium shrink-0">
                        ★ Quê tổ
                      </span>
                    )}
                    {r.unit.macroRegion === 'nuoc_ngoai' && (
                      <span className="text-[11px] text-stone-500 shrink-0">· Hải ngoại</span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500 truncate mt-0.5 tabular-nums">
                    {r.livingMembers.length} con cháu · {r.burialMembers.length} mộ phần
                    {standard === 'vn_2025' && r.legacySubLabels.length > 0
                      ? ` · Gốc: ${r.legacySubLabels.join(', ')}`
                      : ''}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-emerald-950 tabular-nums shrink-0">
                  {r.totalCount}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  // Reusable Cemeteries Directory + Multi-Stop Tảo Mộ Route Builder
  const renderCemeteriesBody = () => (
    <div className="space-y-3">
      {/* Multi-Stop Route Sticky Strip */}
      <div className="rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="text-xs text-stone-700 leading-snug">
          <span className="font-semibold text-stone-900">Lộ trình Tảo mộ liên hoàn:</span>{' '}
          {selectedRouteSites.length === 0 ? (
            <span>Tích chọn nhiều khu mộ bên dưới để tạo 1 tuyến Google Maps đi lần lượt.</span>
          ) : (
            <span className="tabular-nums">
              Đã chọn <strong className="text-emerald-950">{selectedRouteSites.length}</strong> điểm dừng
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedRouteSites.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setSelectedRouteSiteKeys([])}
                className="min-h-[34px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-xs text-stone-600 hover:text-stone-900 cursor-pointer whitespace-nowrap"
              >
                Bỏ chọn
              </button>
              <a
                href={multiStopRouteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[34px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Route className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mở lộ trình ({selectedRouteSites.length})</span>
              </a>
            </>
          )}
        </div>
      </div>

      {filteredCemeteries.length === 0 ? (
        <p className="text-xs text-stone-500 text-center py-8">
          Chưa có khu mộ phần nào khớp từ khóa tìm kiếm.
        </p>
      ) : (
        <div className="space-y-2.5">
          {filteredCemeteries.map((site) => {
            const isChecked = selectedRouteSiteKeys.includes(site.groupKey);
            return (
              <div
                key={site.groupKey}
                className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                  isChecked
                    ? 'border-emerald-900/45 bg-emerald-950/[0.03]'
                    : 'border-[#E7E2D8] bg-white'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleToggleRouteSite(site.groupKey)}
                    title="Chọn vào lộ trình đi thăm nhiều mộ"
                    aria-label={`Chọn ${site.displayName} vào lộ trình tảo mộ`}
                    className="mt-0.5 text-emerald-900 hover:text-emerald-700 cursor-pointer shrink-0"
                  >
                    {isChecked ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4 text-stone-400" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-medium text-sm text-stone-900 leading-snug">
                        {site.displayName}
                      </h4>
                      <span className="font-mono text-xs font-semibold text-amber-800 tabular-nums shrink-0">
                        {site.members.length} mộ
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {site.regionLabel}
                      {site.legacyRegionLabel ? ` · Gốc: ${site.legacyRegionLabel}` : ''}
                      {site.hasExactCoords ? ' · Đã ghim GPS' : ''}
                    </p>
                  </div>
                </div>

                {/* Members buried here + lunar memorial dates */}
                <div className="pl-6 space-y-1">
                  {site.members.slice(0, 6).map(({ member: m, lunarLabel }) => {
                    const kInfo = kinshipMap[m.id];
                    const editable = canPinGraveFor(m.id);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectProfile(m.id)}
                          className="text-emerald-950 hover:underline text-left truncate cursor-pointer"
                        >
                          <span className="font-medium">{m.fullName}</span>
                          <span className="text-stone-500">
                            {' '}
                            · {kInfo?.safeDoiLabel ?? `Đời ${m.generation}`}
                            {lunarLabel ? ` · Giỗ ${lunarLabel}` : ''}
                          </span>
                        </button>
                        {editable && (
                          <button
                            type="button"
                            onClick={() => openGpsPinModal(m)}
                            title="Ghim tọa độ GPS hoặc dán link Google Maps cho phần mộ này"
                            className="text-[11px] text-amber-900 hover:underline shrink-0 cursor-pointer whitespace-nowrap"
                          >
                            Ghim GPS
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {site.members.length > 6 && (
                    <p className="text-[11px] text-stone-400">
                      và +{site.members.length - 6} vị khác tại khu mộ này
                    </p>
                  )}
                </div>

                {/* Action bar */}
                <div className="pl-6 flex flex-wrap items-center gap-1.5 pt-0.5">
                  <a
                    href={site.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[34px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Chỉ đường</span>
                  </a>
                  {site.lat !== null && site.lng !== null && (
                    <button
                      type="button"
                      onClick={() => handleInspectCemeteryOnSatellite(site)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-stone-700 text-xs font-medium hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Satellite className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Soi vệ tinh</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleShareZalo(
                        buildZaloBurialShareText({
                          clanName,
                          title: `Khu mộ phần (${site.members.length} phần mộ)`,
                          placeName: site.displayName,
                          regionLabel: site.regionLabel,
                          memberLines: site.members.map(
                            (it) =>
                              `${it.member.fullName}${it.lunarLabel ? ` (Giỗ ${it.lunarLabel})` : ''}`
                          ),
                          mapsUrl: site.mapsUrl,
                        }),
                        site.displayName
                      )
                    }
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-stone-700 text-xs font-medium hover:bg-[#FAF8F4] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Chia sẻ Zalo</span>
                  </button>
                  {site.members.some((it) => canPinGraveFor(it.member.id)) && (
                    <button
                      type="button"
                      onClick={() => openBatchCemeteryPinModal(site)}
                      title="Ghim 1 tọa độ chung cho cả khu nghĩa trang này"
                      className="min-h-[34px] px-2.5 rounded-lg border border-amber-800/30 bg-amber-50/80 text-amber-950 text-xs font-medium hover:bg-amber-100/80 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {site.members.length > 1 ? 'Ghim cả khu mộ' : 'Ghim GPS'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // Reusable Unmapped Records Audit List (Actionable!)
  const renderUnmappedBody = () => (
    <div className="space-y-3">
      <div className="rounded-xl border border-amber-800/20 bg-amber-50/50 p-3 text-xs text-stone-700 leading-relaxed space-y-2">
        <p>
          Danh sách gồm <strong>{unmappedLivingCount}</strong> con cháu chưa rõ Tỉnh/Quê quán và{' '}
          <strong>{unmappedBurialCount}</strong> hồ sơ đã mất chưa ghi Nơi an táng/Quê quán. Chạm vào từng hồ sơ để cập nhật bổ sung.
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: `Tất cả (${geo.unmappedMembers.length})` },
              { id: 'living', label: `Con cháu (${unmappedLivingCount})` },
              { id: 'burial', label: `Mộ phần (${unmappedBurialCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setUnmappedFilter(f.id)}
              className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                unmappedFilter === f.id
                  ? 'bg-amber-900 text-white'
                  : 'bg-white border border-[#DCD6CA] text-stone-700 hover:bg-stone-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {filteredUnmapped.length === 0 ? (
        <p className="text-xs text-emerald-900 font-medium text-center py-8">
          Tuyệt vời! Toàn bộ hồ sơ đang lọc đã có đủ thông tin định vị địa lý.
        </p>
      ) : (
        <div className="divide-y divide-[#EFECE4] border border-[#EFECE4] rounded-xl overflow-hidden">
          {filteredUnmapped.map(({ member: m, kind, reason }) => {
            const kInfo = kinshipMap[m.id];
            const editable = canPinGraveFor(m.id);
            return (
              <div
                key={`${kind}-${m.id}`}
                className="p-3 bg-white flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectProfile(m.id)}
                    className="text-sm font-semibold text-stone-900 hover:text-emerald-900 hover:underline text-left truncate block cursor-pointer"
                  >
                    {m.fullName}
                  </button>
                  <p className="text-xs text-stone-500 mt-0.5 truncate">
                    {kInfo?.safeDoiLabel ?? `Đời ${m.generation}`} ·{' '}
                    {kind === 'burial' ? 'Mộ phần' : 'Con cháu'} · {reason}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {kind === 'burial' && editable && (
                    <button
                      type="button"
                      onClick={() => openGpsPinModal(m)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-amber-800/30 bg-amber-50 text-amber-950 text-xs font-medium hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                    >
                      Ghim mộ
                    </button>
                  )}
                  {kind === 'living' && editable && (
                    <button
                      type="button"
                      onClick={() => openLivingPinModal(m)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-emerald-900/25 bg-emerald-950/[0.04] text-emerald-950 text-xs font-medium hover:bg-emerald-950/10 cursor-pointer whitespace-nowrap"
                    >
                      Gán Phường/Xã
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectProfile(m.id)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-emerald-950 text-xs font-medium hover:bg-stone-100 cursor-pointer whitespace-nowrap"
                  >
                    Hồ sơ
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <section className="space-y-4 sm:space-y-5">
      {/* Inline Toast Feedback */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-stone-900 text-[#FAF8F4] text-xs font-medium shadow-lg flex items-center gap-2 max-w-[92vw]"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      {/* Header & Top Controls */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-4 border-b border-[#E7E2D8]">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-900">
            Địa lý dòng họ · Bản đồ tương tác &amp; Tảo mộ GPS
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 tracking-tight">
            Bản đồ phân bố con cháu &amp; Mộ phần
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 tabular-nums">
            {geo.domesticRegions.length} tỉnh/thành Việt Nam · {geo.overseasRegions.length} quốc gia hải ngoại ·{' '}
            {geo.totalMappedLiving} con cháu · {geo.totalMappedBurials} mộ phần
            {geo.totalExactPinnedGraves > 0 ? ` (${geo.totalExactPinnedGraves} mộ có GPS)` : ''}
          </p>
        </div>

        <div className="flex flex-col items-start xl:items-end gap-2">
          {/* Primary Layer Switcher */}
          <div className="w-full sm:w-auto overflow-x-auto no-scrollbar">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8]">
              {(
                [
                  { id: 'all', label: 'Toàn bộ' },
                  { id: 'living', label: `Con cháu (${geo.totalMappedLiving})` },
                  { id: 'burial', label: `Mộ phần (${geo.totalMappedBurials})` },
                  { id: 'migration', label: 'Hành trình di cư' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLayer(item.id)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    layer === item.id
                      ? 'bg-white text-emerald-950 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Second Row: 34-Province 2025 Toggle + Kinship Scope */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Chuẩn địa giới hành chính"
              className="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#DCD6CA]"
            >
              <button
                type="button"
                onClick={() => setStandard('vn_2025')}
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  standard === 'vn_2025'
                    ? 'bg-emerald-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                34 tỉnh mới (2025)
              </button>
              <button
                type="button"
                onClick={() => setStandard('legacy_63')}
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  standard === 'legacy_63'
                    ? 'bg-emerald-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                63 tỉnh gốc
              </button>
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
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    kinshipScope === opt.id
                      ? 'bg-stone-900 text-white'
                      : 'bg-white border border-[#E7E2D8] text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Ancestral Hall Spotlight Ribbon */}
      {ancestralHallAddress && ancestralHallMeta && (
        <div className="rounded-2xl bg-white border border-[#DCD6CA] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-950/[0.06] text-emerald-900 flex items-center justify-center shrink-0">
              <Landmark className="w-4.5 h-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-900">
                Nhà thờ họ / Từ đường {clanName} · Quê tổ {geo.originUnit.shortLabel}
              </p>
              <p className="text-sm font-semibold text-stone-900 truncate">
                {ancestralHallMeta.placeName || ancestralHallAddress}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleShareZalo(
                  buildZaloBurialShareText({
                    clanName,
                    title: `Nhà thờ họ / Từ đường ${clanName}`,
                    placeName: ancestralHallMeta.placeName || ancestralHallAddress,
                    mapsUrl: ancestralHallMeta.mapsUrl,
                  }),
                  `Nhà thờ họ ${clanName}`
                )
              }
              className="min-h-[38px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-stone-700 text-xs font-medium hover:bg-stone-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chia sẻ Zalo</span>
            </button>
            <a
              href={ancestralHallMeta.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chỉ đường</span>
            </a>
          </div>
        </div>
      )}

      {/* Migration Arcs Filter Strip (visible when exploring Migration layer) */}
      {layer === 'migration' && (
        <div className="rounded-2xl bg-white border border-amber-800/25 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
              <Route className="w-3.5 h-3.5 text-amber-800" aria-hidden="true" />
              <span>
                Hành trình lan tỏa từ Quê tổ {geo.originUnit.label} đến {geo.migrationArcs.length} địa phương
              </span>
            </p>
            <p className="text-xs text-stone-500">
              Di chuột hoặc chạm vào từng đường cung để xem số lượng con cháu và khoảng đời di cư.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#FAF8F4] border border-[#DCD6CA]">
              {(
                [
                  { id: 'all', label: 'Mọi đời' },
                  { id: 'early', label: 'Các đời trước' },
                  { id: 'modern', label: 'Các đời gần đây' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenerationRange(g.id)}
                  className={`min-h-[30px] px-2.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    generationRange === g.id
                      ? 'bg-amber-900 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            {availableBranches.length > 1 && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Lọc theo chi phái"
                className="min-h-[34px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-xs text-stone-800"
              >
                <option value="all">Tất cả chi phái</option>
                {availableBranches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {/* Mobile-Only Ergonomic Segment Switcher (Zero scrolling past map to reach burials!) */}
      <div className="lg:hidden grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8]">
        {(
          [
            { id: 'map', label: 'Bản đồ', icon: MapIcon },
            { id: 'provinces', label: `Tỉnh (${geo.allRegions.length})`, icon: Compass },
            { id: 'cemeteries', label: `Mộ (${geo.cemeteryGroups.length})`, icon: MapPin },
            { id: 'unmapped', label: `Thiếu (${geo.unmappedMembers.length})`, icon: AlertCircle },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = mobileTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setMobileTab(t.id);
                if (t.id !== 'map') setMobileSheetOpen(false);
              }}
              className={`min-h-[44px] px-1.5 rounded-lg text-[11px] font-medium flex flex-col items-center justify-center gap-0.5 whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'bg-white text-emerald-950 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Responsive Split-Pane (Desktop: 7/5 full-height side-by-side; Mobile: focused tab) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT COLUMN: Interactive Leaflet Map + Overseas Countries Strip */}
        <div
          className={`lg:col-span-7 flex flex-col gap-3.5 ${
            mobileTab !== 'map' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <ClanLeafletMap
            regions={geo.domesticRegions}
            livingAreaPins={geo.livingAreaPins}
            exactGravePins={geo.exactGravePins}
            originUnit={geo.originUnit}
            migrationArcs={geo.migrationArcs}
            layer={layer}
            selectedRegionKey={activeRegion?.unit.key ?? null}
            focusRequest={focusRequest}
            basemap={basemap}
            onBasemapChange={setBasemap}
            onSelectRegion={(key) => handleSelectRegion(key, true)}
            onSelectLivingArea={handleSelectLivingAreaPin}
            onSelectGraveMember={(member) => {
              onSelectProfile(member.id);
            }}
            heightClassName="h-[58vh] min-h-[390px] sm:h-[520px] lg:h-[640px]"
          />

          {/* Compact Overseas Countries Breakdown + Actionable Unmapped Link */}
          <div className="rounded-2xl bg-white border border-[#E7E2D8] p-3.5 sm:p-4 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                <Globe className="w-4 h-4 text-emerald-900 shrink-0" aria-hidden="true" />
                <span>
                  Con cháu Hải ngoại ({geo.overseasRegions.reduce((s, r) => s + r.totalCount, 0)} thành viên · {geo.overseasRegions.length} quốc gia)
                </span>
              </div>
              {geo.unmappedMembers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRightTab('unmapped');
                    setMobileTab('unmapped');
                  }}
                  className="text-xs font-medium text-amber-900 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cần bổ sung địa danh ({geo.unmappedMembers.length} hồ sơ) →</span>
                </button>
              )}
            </div>

            {geo.overseasRegions.length === 0 ? (
              <p className="text-xs text-stone-500">
                Chưa ghi nhận hồ sơ nào sinh sống tại nước ngoài trong phạm vi đang lọc.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {geo.overseasRegions.map((country) => {
                  const isSelected = activeRegion?.unit.key === country.unit.key;
                  return (
                    <button
                      key={country.unit.key}
                      type="button"
                      onClick={() => handleSelectRegion(country.unit.key, true)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-emerald-900 text-white'
                          : 'bg-[#FAF8F4] border border-[#E7E2D8] text-stone-800 hover:border-emerald-900/40'
                      }`}
                    >
                      <span>{country.unit.shortLabel}</span>
                      <span className="font-mono tabular-nums opacity-80">
                        ({country.totalCount})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (Desktop full-height 4-tab Inspector / Mobile dedicated tab panel) */}
        <div
          className={`lg:col-span-5 rounded-2xl bg-white border border-[#E7E2D8] p-4 sm:p-5 flex flex-col gap-3.5 lg:h-[756px] ${
            mobileTab === 'map' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Desktop 4-Tab Bar */}
          <div className="hidden lg:grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8] shrink-0">
            {(
              [
                { id: 'detail', label: 'Chi tiết' },
                { id: 'provinces', label: `Tỉnh (${geo.allRegions.length})` },
                { id: 'cemeteries', label: `Mộ (${geo.cemeteryGroups.length})` },
                { id: 'unmapped', label: `Thiếu (${geo.unmappedMembers.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id)}
                className={`min-h-[34px] px-2 rounded-lg text-xs font-medium whitespace-nowrap truncate cursor-pointer transition-colors ${
                  rightTab === tab.id
                    ? 'bg-white text-emerald-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Box (for Province, Cemetery, Unmapped views) */}
          {(rightTab !== 'detail' || mobileTab !== 'map') && (
            <div className="relative shrink-0">
              <Search
                className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tỉnh thành, tên cụ, khu nghĩa trang..."
                className="w-full min-h-[40px] pl-9 pr-8 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900 focus:outline-none focus:border-emerald-900"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto pr-1 min-h-[320px]">
            {/* Desktop renders based on rightTab; Mobile renders based on mobileTab */}
            <div className="hidden lg:block">
              {rightTab === 'detail' && renderRegionDetailBody()}
              {rightTab === 'provinces' && renderProvinceListBody()}
              {rightTab === 'cemeteries' && renderCemeteriesBody()}
              {rightTab === 'unmapped' && renderUnmappedBody()}
            </div>

            <div className="lg:hidden">
              {mobileTab === 'provinces' && renderProvinceListBody()}
              {mobileTab === 'cemeteries' && renderCemeteriesBody()}
              {mobileTab === 'unmapped' && renderUnmappedBody()}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Sheet when tapping a province/country marker on the map */}
      {mobileSheetOpen && activeRegion && mobileTab === 'map' && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex flex-col justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="animate-slide-up bg-white rounded-t-3xl border-t border-[#DCD6CA] shadow-2xl max-h-[76vh] flex flex-col pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-2 px-4 flex items-center justify-between border-b border-[#EFECE4] shrink-0">
              <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto absolute left-1/2 -translate-x-1/2 top-2" />
              <span className="text-xs font-semibold text-emerald-900 pt-2">
                Chi tiết khu vực trên bản đồ
              </span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Đóng ngăn chi tiết"
                className="w-9 h-9 rounded-full bg-[#FAF8F4] text-stone-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-4 py-4">{renderRegionDetailBody()}</div>
          </div>
        </div>
      )}

      {/* Unified Interactive Map & 2-Tier Ward/Commune/GPS Pin Picker Modal */}
      <LocationPinPickerModal
        open={Boolean(locationPicker)}
        mode={locationPicker?.mode ?? 'living'}
        title={
          locationPicker?.mode === 'living'
            ? `Chỉnh sửa vị trí sinh sống — ${locationPicker.member.fullName}`
            : locationPicker?.mode === 'burial'
            ? `Ghim tọa độ mộ phần — ${locationPicker.member.fullName}`
            : locationPicker?.mode === 'cemetery_batch'
            ? `Ghim GPS khu mộ — ${locationPicker.site.displayName}`
            : ''
        }
        subtitle={
          locationPicker?.mode === 'cemetery_batch'
            ? `${locationPicker.site.regionLabel} · ${locationPicker.site.members.length} phần mộ trong nhóm`
            : undefined
        }
        initialValue={
          locationPicker?.mode === 'living'
            ? locationPicker.member.province ?? ''
            : locationPicker?.mode === 'burial'
            ? locationPicker.member.burialPlace ?? ''
            : locationPicker?.mode === 'cemetery_batch'
            ? locationPicker.site.displayName
            : ''
        }
        fallbackLocationHint={
          locationPicker?.mode === 'living'
            ? locationPicker.member.hometown || locationPicker.member.birthPlace || ''
            : locationPicker?.mode === 'burial'
            ? formatCleanLocationLabel(locationPicker.member.province) || locationPicker.member.hometown || ''
            : locationPicker?.mode === 'cemetery_batch'
            ? locationPicker.site.regionLabel
            : ''
        }
        initialLat={
          locationPicker?.mode === 'cemetery_batch' ? locationPicker.site.lat : null
        }
        initialLng={
          locationPicker?.mode === 'cemetery_batch' ? locationPicker.site.lng : null
        }
        affectedCount={
          locationPicker?.mode === 'cemetery_batch' ? locationPicker.site.members.length : 1
        }
        existingPinnedCount={
          locationPicker?.mode === 'cemetery_batch'
            ? locationPicker.site.members.filter((it) => it.geo.hasDirectPin).length
            : 0
        }
        saving={savingPin}
        onClose={() => !savingPin && setLocationPicker(null)}
        onConfirm={handleConfirmLocationPicker}
      />
    </section>
  );
};
