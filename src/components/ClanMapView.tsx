import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  ChevronUp,
  Compass,
  Crosshair,
  ExternalLink,
  Globe,
  Landmark,
  Map as MapIcon,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  Satellite,
  Search,
  Share2,
  SlidersHorizontal,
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
import { parseTwoTierLivingLocation } from '../utils/vnAdmin2025';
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

/**
 * Local ErrorBoundary strictly isolating the Leaflet map canvas so that even an
 * unexpected browser/tile/WebGL quirk on mobile can NEVER take down the whole app.
 */
class MapCanvasErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; onReset?: () => void }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('ClanLeafletMap isolated error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-[380px] sm:h-[500px] lg:h-[640px] rounded-2xl border border-[#DCD6CA] bg-[#FAF8F4] flex flex-col items-center justify-center p-6 text-center space-y-3">
          <Compass className="w-9 h-9 text-stone-400" aria-hidden="true" />
          <div className="space-y-1 max-w-sm">
            <p className="font-serif text-base font-semibold text-stone-900">
              Bản đồ cần làm mới lại khung hình
            </p>
            <p className="text-xs text-stone-600 leading-relaxed">
              Dữ liệu con cháu và mộ phần vẫn an toàn. Chạm nút bên dưới để mở lại bản đồ tương tác.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onReset?.();
            }}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-900 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-emerald-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tải lại bản đồ</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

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

function getMemberWardBucketLabel(member: Member): string {
  const parsed = parseTwoTierLivingLocation(member.province);
  if (parsed.scope === 'overseas') {
    return parsed.overseasCity || 'Khu vực khác';
  }
  return parsed.wardName || 'Chưa ghi Phường/Xã';
}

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
  const [selectedWardFilter, setSelectedWardFilter] = useState<string | null>(null);
  const [selectedLivingPinMemberIds, setSelectedLivingPinMemberIds] = useState<string[] | null>(
    null
  );
  const [selectedLivingPinTitle, setSelectedLivingPinTitle] = useState<string | null>(null);

  const [rightTab, setRightTab] = useState<DesktopRightTab>('detail');
  const [mobileTab, setMobileTab] = useState<MobileSectionTab>('map');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mapResetKey, setMapResetKey] = useState(0);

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

  // 2-tier Ward/Commune breakdown inside activeRegion for instant sub-area drilldown
  const activeRegionWards = useMemo(() => {
    if (!activeRegion || activeRegion.livingMembers.length === 0) return [];
    const counts = new Map<string, number>();
    for (const m of activeRegion.livingMembers) {
      const label = getMemberWardBucketLabel(m);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => {
        const aMissing = a.label.startsWith('Chưa ghi');
        const bMissing = b.label.startsWith('Chưa ghi');
        if (aMissing !== bMissing) return aMissing ? 1 : -1;
        return b.count - a.count || a.label.localeCompare(b.label, 'vi');
      });
  }, [activeRegion]);

  const ancestralHallMeta = useMemo(
    () => (ancestralHallAddress ? extractBurialGeoMeta(ancestralHallAddress) : null),
    [ancestralHallAddress]
  );

  const activeFilterCount =
    (standard !== 'vn_2025' ? 1 : 0) +
    (kinshipScope !== 'clan_family' ? 1 : 0) +
    (generationRange !== 'all' ? 1 : 0) +
    (branchFilter !== 'all' ? 1 : 0);

  // Filtered lists inside inspector
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredRegions = useMemo(() => {
    if (!normalizedSearch) return geo.allRegions;
    return geo.allRegions.filter(
      (r) =>
        r.unit.label.toLowerCase().includes(normalizedSearch) ||
        r.legacySubLabels.some((l) => l.toLowerCase().includes(normalizedSearch)) ||
        r.livingMembers.some((m) => (m.fullName || '').toLowerCase().includes(normalizedSearch)) ||
        r.burialMembers.some((m) => (m.fullName || '').toLowerCase().includes(normalizedSearch))
    );
  }, [geo.allRegions, normalizedSearch]);

  const filteredCemeteries = useMemo(() => {
    if (!normalizedSearch) return geo.cemeteryGroups;
    return geo.cemeteryGroups.filter(
      (s) =>
        s.displayName.toLowerCase().includes(normalizedSearch) ||
        s.regionLabel.toLowerCase().includes(normalizedSearch) ||
        (s.legacyRegionLabel ?? '').toLowerCase().includes(normalizedSearch) ||
        s.members.some((item) =>
          (item.member.fullName || '').toLowerCase().includes(normalizedSearch)
        )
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
        (u.member.fullName || '').toLowerCase().includes(normalizedSearch) ||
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
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    setFocusRequest({ lat, lng, zoom, nonce: Date.now() + Math.random() });
  };

  const clearWardSelection = () => {
    setSelectedWardFilter(null);
    setSelectedLivingPinMemberIds(null);
    setSelectedLivingPinTitle(null);
  };

  const handleSelectRegion = (regionKey: string, openSheetOnMobile = true) => {
    setSelectedRegionKey(regionKey);
    clearWardSelection();
    setRightTab('detail');
    const reg = regionByKey.get(regionKey);
    if (reg && reg.unit.macroRegion !== 'nuoc_ngoai') {
      flyToPoint(reg.unit.lat, reg.unit.lng, 8);
    }
    if (openSheetOnMobile) {
      setMobileSheetOpen(true);
    }
  };

  const handleSelectLivingAreaPin = (pin: LivingAreaPin) => {
    setSelectedRegionKey(pin.parentRegionKey);
    setSelectedWardFilter(null);
    setSelectedLivingPinMemberIds(pin.members.map((m) => m.id));
    setSelectedLivingPinTitle(pin.label);
    setRightTab('detail');
    setMobileSheetOpen(true);
    flyToPoint(pin.lat, pin.lng, 11);
  };

  const handleInspectCemeteryOnSatellite = (site: GroupedCemeterySite) => {
    if (site.lat !== null && site.lng !== null) {
      setBasemap('satellite');
      setLayer('burial');
      setMobileTab('map');
      setMobileSheetOpen(false);
      flyToPoint(site.lat, site.lng, site.hasExactCoords ? 16 : 11);
      if (site.regionKey) {
        setSelectedRegionKey(site.regionKey);
        clearWardSelection();
      }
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

  const canPinGraveFor = (memberId: string) =>
    Boolean(onUpdateMember && (!canEditMember || canEditMember(memberId)));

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

    const regionMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      activeRegion.unit.label + (activeRegion.unit.macroRegion === 'nuoc_ngoai' ? '' : ', Việt Nam')
    )}`;

    const pinMemberIdSet = selectedLivingPinMemberIds
      ? new Set(selectedLivingPinMemberIds)
      : null;

    const displayedLivingMembers = activeRegion.livingMembers.filter((m) => {
      if (pinMemberIdSet) return pinMemberIdSet.has(m.id);
      if (selectedWardFilter) return getMemberWardBucketLabel(m) === selectedWardFilter;
      return true;
    });

    const isFilteredBySubArea = Boolean(pinMemberIdSet || selectedWardFilter);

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
              {activeRegion.pinnedBurialCount > 0
                ? ` · ${activeRegion.pinnedBurialCount} mộ có GPS`
                : ''}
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
            className="min-h-[38px] px-3 rounded-xl border border-[#DCD6CA] text-xs font-medium text-emerald-900 hover:bg-[#FAF8F4] inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mở Maps</span>
          </a>
        </div>

        {/* Active Ward Pin Banner (when tapped a Ward/Commune pin on zoomed map) */}
        {selectedLivingPinTitle && (
          <div className="rounded-xl border border-emerald-900/25 bg-emerald-950/[0.04] px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-emerald-900">Đang lọc theo khu vực đã chọn</p>
              <p className="text-xs font-semibold text-stone-900 truncate">
                {selectedLivingPinTitle} ({displayedLivingMembers.length} con cháu)
              </p>
            </div>
            <button
              type="button"
              onClick={clearWardSelection}
              className="min-h-[32px] px-2.5 rounded-lg bg-white border border-[#DCD6CA] text-xs font-medium text-stone-700 hover:text-stone-950 shrink-0 cursor-pointer whitespace-nowrap"
            >
              Xem cả tỉnh
            </button>
          </div>
        )}

        {/* Burial Members in Selected Region */}
        {!pinMemberIdSet &&
          (layer === 'all' || layer === 'burial' || layer === 'migration') &&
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
                  const lunar = formatLunarDateLabel(
                    m.lunarMemorialDate,
                    Boolean(m.isLunarLeapDeath)
                  );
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
                            className="min-h-[36px] px-2.5 rounded-lg bg-emerald-900 text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-emerald-800 whitespace-nowrap"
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
                            className="min-h-[36px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-stone-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-[#FAF8F4] cursor-pointer whitespace-nowrap"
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
                            className="min-h-[36px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-stone-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-[#FAF8F4] cursor-pointer whitespace-nowrap"
                          >
                            <Share2 className="w-3 h-3" aria-hidden="true" />
                            <span>Zalo</span>
                          </button>
                        )}
                        {editable && (
                          <button
                            type="button"
                            onClick={() => openGpsPinModal(m)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-amber-800/30 bg-amber-50/70 text-amber-950 text-xs font-medium inline-flex items-center gap-1 hover:bg-amber-100/70 cursor-pointer whitespace-nowrap"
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

        {/* Living Descendants in Selected Region + 2-Tier Ward Filter Bar */}
        {(layer === 'all' || layer === 'living' || layer === 'migration') &&
          activeRegion.livingMembers.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Con cháu đang sinh sống ({displayedLivingMembers.length}
                    {isFilteredBySubArea ? `/${activeRegion.livingMembers.length}` : ''})
                  </span>
                </h4>
              </div>

              {/* Quick Ward/Commune Filter Controls when province has multiple wards */}
              {!pinMemberIdSet && activeRegionWards.length >= 2 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => setSelectedWardFilter(null)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      selectedWardFilter === null
                        ? 'bg-emerald-900 text-white'
                        : 'bg-[#FAF8F4] border border-[#E7E2D8] text-stone-700 hover:text-stone-950'
                    }`}
                  >
                    Tất cả ({activeRegion.livingMembers.length})
                  </button>
                  {activeRegionWards.map((w) => {
                    const active = selectedWardFilter === w.label;
                    return (
                      <button
                        key={w.label}
                        type="button"
                        onClick={() => setSelectedWardFilter(active ? null : w.label)}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                          active
                            ? 'bg-emerald-900 text-white'
                            : 'bg-[#FAF8F4] border border-[#E7E2D8] text-stone-700 hover:text-stone-950'
                        }`}
                      >
                        {w.label} ({w.count})
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="divide-y divide-[#EFECE4] border border-[#EFECE4] rounded-xl overflow-hidden">
                {displayedLivingMembers.map((m) => {
                  const kInfo = kinshipMap[m.id];
                  const livingMeta = parseLivingLocationMeta(m.province);
                  const editable = canPinGraveFor(m.id);
                  return (
                    <div
                      key={m.id}
                      className="min-h-[56px] px-3 py-2.5 bg-white hover:bg-[#FAF8F4] flex items-center justify-between gap-2"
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
                          {livingMeta.hasCustomCoords ? ' · Đã chấm GPS' : ''}
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {editable && (
                          <button
                            type="button"
                            onClick={() => openLivingPinModal(m)}
                            title="Sửa Phường/Xã hoặc chấm lại vị trí sinh sống trên bản đồ"
                            className="min-h-[36px] px-2.5 rounded-lg border border-emerald-900/25 bg-emerald-950/[0.04] text-emerald-950 text-[11px] font-medium hover:bg-emerald-950/10 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>Sửa vị trí</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectProfile(m.id)}
                          className="min-h-[36px] px-1.5 text-xs text-emerald-900 font-medium hover:underline cursor-pointer whitespace-nowrap"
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

  // Reusable Full Province List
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
                  if (mobileTab === 'provinces') {
                    setMobileTab('map');
                  }
                  handleSelectRegion(r.unit.key, true);
                }}
                className={`w-full min-h-[56px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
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
                className="min-h-[36px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-xs text-stone-600 hover:text-stone-900 cursor-pointer whitespace-nowrap"
              >
                Bỏ chọn
              </button>
              <a
                href={multiStopRouteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap"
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
                    className="mt-0.5 text-emerald-900 hover:text-emerald-700 cursor-pointer shrink-0 p-1 -m-1"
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
                      <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(m.id)}
                          className="text-emerald-950 hover:underline text-left truncate cursor-pointer py-0.5"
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
                            className="text-[11px] text-amber-900 hover:underline shrink-0 cursor-pointer whitespace-nowrap py-1"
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
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Chỉ đường</span>
                  </a>
                  {site.lat !== null && site.lng !== null && (
                    <button
                      type="button"
                      onClick={() => handleInspectCemeteryOnSatellite(site)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-stone-700 text-xs font-medium hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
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
                    className="min-h-[36px] px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-stone-700 text-xs font-medium hover:bg-[#FAF8F4] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Chia sẻ Zalo</span>
                  </button>
                  {site.members.some((it) => canPinGraveFor(it.member.id)) && (
                    <button
                      type="button"
                      onClick={() => openBatchCemeteryPinModal(site)}
                      title="Ghim 1 tọa độ chung cho cả khu nghĩa trang này"
                      className="min-h-[36px] px-2.5 rounded-lg border border-amber-800/30 bg-amber-50/80 text-amber-950 text-xs font-medium hover:bg-amber-100/80 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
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

  // Reusable Unmapped Records Audit List
  const renderUnmappedBody = () => (
    <div className="space-y-3">
      <div className="rounded-xl border border-amber-800/20 bg-amber-50/50 p-3 text-xs text-stone-700 leading-relaxed space-y-2">
        <p>
          Danh sách gồm <strong>{unmappedLivingCount}</strong> con cháu chưa rõ Tỉnh/Quê quán và{' '}
          <strong>{unmappedBurialCount}</strong> hồ sơ đã mất chưa ghi Nơi an táng/Quê quán. Chạm vào từng hồ sơ để cập nhật bổ sung.
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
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
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer whitespace-nowrap ${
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
                      className="min-h-[36px] px-2.5 rounded-lg border border-amber-800/30 bg-amber-50 text-amber-950 text-xs font-medium hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                    >
                      Ghim mộ
                    </button>
                  )}
                  {kind === 'living' && editable && (
                    <button
                      type="button"
                      onClick={() => openLivingPinModal(m)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-emerald-900/25 bg-emerald-950/[0.04] text-emerald-950 text-xs font-medium hover:bg-emerald-950/10 cursor-pointer whitespace-nowrap"
                    >
                      Gán Phường/Xã
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectProfile(m.id)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-emerald-950 text-xs font-medium hover:bg-stone-100 cursor-pointer whitespace-nowrap"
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

  // Reusable Secondary Filters Content (shown inline on desktop, inside clean toggle drawer on mobile)
  const renderSecondaryControls = () => (
    <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2.5 lg:gap-2">
      <div className="space-y-1 lg:space-y-0">
        <p className="lg:hidden text-[11px] font-semibold text-stone-500">Chuẩn địa giới hành chính</p>
        <div
          role="group"
          aria-label="Chuẩn địa giới hành chính"
          className="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#DCD6CA] w-full sm:w-auto"
        >
          <button
            type="button"
            onClick={() => setStandard('vn_2025')}
            className={`flex-1 sm:flex-initial min-h-[34px] lg:min-h-[30px] px-2.5 rounded-md text-xs lg:text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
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
            className={`flex-1 sm:flex-initial min-h-[34px] lg:min-h-[30px] px-2.5 rounded-md text-xs lg:text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              standard === 'legacy_63'
                ? 'bg-emerald-900 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            63 tỉnh gốc
          </button>
        </div>
      </div>

      <div className="space-y-1 lg:space-y-0">
        <p className="lg:hidden text-[11px] font-semibold text-stone-500">Phạm vi thành viên</p>
        <div
          role="group"
          aria-label="Phạm vi dòng họ trên bản đồ"
          className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 lg:gap-1"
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
              className={`min-h-[36px] lg:min-h-[30px] px-2.5 rounded-lg text-xs lg:text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
  );

  return (
    <section className="space-y-3 sm:space-y-4">
      {/* Inline Toast Feedback */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-stone-900 text-[#FAF8F4] text-xs font-medium shadow-lg flex items-center gap-2 max-w-[92vw]"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      {/* ZONE 1: Compact Responsive Header + Primary Layer Bar */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 pb-3 border-b border-[#E7E2D8]">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <p className="hidden sm:block text-xs font-medium text-emerald-900">
              Địa lý dòng họ · Bản đồ tương tác &amp; Tảo mộ GPS
            </p>
            <h1 className="font-serif text-xl sm:text-3xl font-semibold text-stone-900 tracking-tight">
              Bản đồ phân bố &amp; Mộ phần
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 tabular-nums">
              {geo.domesticRegions.length} tỉnh · {geo.totalMappedLiving} con cháu ·{' '}
              {geo.totalMappedBurials} mộ phần
              {geo.overseasRegions.length > 0 ? ` · ${geo.overseasRegions.length} hải ngoại` : ''}
            </p>
          </div>

          {/* Mobile-Only Compact Filter Toggle (keeps 6 secondary controls tucked cleanly away!) */}
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            aria-expanded={mobileFiltersOpen}
            className={`lg:hidden min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              mobileFiltersOpen || activeFilterCount > 0
                ? 'border-emerald-900 bg-emerald-900 text-white'
                : 'border-[#DCD6CA] bg-white text-stone-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Bộ lọc</span>
            {activeFilterCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white/20 text-[10px] font-bold flex items-center justify-center tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Desktop Controls + Mobile Single-Row Layer Bar */}
        <div className="flex flex-col items-stretch xl:items-end gap-2">
          {/* Primary Layer Switcher — 4 clean single-line buttons on mobile without overflow */}
          <div className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8]">
            {(
              [
                { id: 'all', mobileLabel: 'Tất cả', desktopLabel: 'Toàn bộ' },
                {
                  id: 'living',
                  mobileLabel: 'Con cháu',
                  desktopLabel: `Con cháu (${geo.totalMappedLiving})`,
                },
                {
                  id: 'burial',
                  mobileLabel: 'Mộ phần',
                  desktopLabel: `Mộ phần (${geo.totalMappedBurials})`,
                },
                { id: 'migration', mobileLabel: 'Di cư', desktopLabel: 'Hành trình di cư' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLayer(item.id)}
                className={`min-h-[38px] sm:min-h-[36px] px-1.5 sm:px-3 rounded-lg text-[11.5px] sm:text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  layer === item.id
                    ? 'bg-white text-emerald-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <span className="sm:hidden">{item.mobileLabel}</span>
                <span className="hidden sm:inline">{item.desktopLabel}</span>
              </button>
            ))}
          </div>

          {/* Desktop Inline Secondary Filters */}
          <div className="hidden lg:block">{renderSecondaryControls()}</div>
        </div>
      </div>

      {/* Mobile Collapsible Secondary Filter Panel (Address standard, Kinship scope, Ancestral Hall) */}
      {mobileFiltersOpen && (
        <div className="lg:hidden rounded-2xl bg-white border border-[#DCD6CA] p-3.5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFECE4]">
            <span className="text-xs font-semibold text-stone-900">
              Tùy chỉnh hiển thị bản đồ
            </span>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              aria-label="Đóng bộ lọc"
              className="p-1 text-stone-500 hover:text-stone-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {renderSecondaryControls()}

          {/* Compact Ancestral Hall inside Filter Drawer on mobile so map stays above the fold */}
          {ancestralHallAddress && ancestralHallMeta && (
            <div className="pt-2.5 border-t border-[#EFECE4] space-y-2">
              <div className="flex items-start gap-2">
                <Landmark className="w-4 h-4 text-emerald-900 mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-emerald-900">
                    Nhà thờ họ / Từ đường {clanName}
                  </p>
                  <p className="text-xs font-semibold text-stone-900">
                    {ancestralHallMeta.placeName || ancestralHallAddress}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={ancestralHallMeta.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-emerald-900 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Chỉ đường Từ đường</span>
                </a>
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
                  className="min-h-[38px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-stone-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Zalo</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Desktop-Only Ancestral Hall Spotlight Ribbon (hidden on mobile to keep Map above the fold!) */}
      {ancestralHallAddress && ancestralHallMeta && (
        <div className="hidden lg:flex rounded-2xl bg-white border border-[#DCD6CA] px-4 py-3 items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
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
        <div className="rounded-2xl bg-white border border-amber-800/25 px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
              <Route className="w-3.5 h-3.5 text-amber-800 shrink-0" aria-hidden="true" />
              <span>
                Lan tỏa từ Quê tổ {geo.originUnit.shortLabel} đến {geo.migrationArcs.length} địa phương
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#FAF8F4] border border-[#DCD6CA]">
              {(
                [
                  { id: 'all', label: 'Mọi đời' },
                  { id: 'early', label: 'Đời trước' },
                  { id: 'modern', label: 'Gần đây' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenerationRange(g.id)}
                  className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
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

      {/* ZONE 2: Mobile-Only Ergonomic 4-Tab Switcher (thumb-friendly 44px height) */}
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
              className={`min-h-[44px] px-1 rounded-lg text-[11px] font-medium flex flex-col items-center justify-center gap-0.5 whitespace-nowrap cursor-pointer transition-colors ${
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

      {/* ZONE 3: Main Responsive Split-Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
        {/* LEFT COLUMN: Interactive Leaflet Map + Mobile Quick-Peek Bar + Overseas Strip */}
        <div
          className={`lg:col-span-7 flex flex-col gap-3 ${
            mobileTab !== 'map' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <MapCanvasErrorBoundary
            key={mapResetKey}
            onReset={() => setMapResetKey((k) => k + 1)}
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
              heightClassName="h-[54dvh] min-h-[370px] sm:h-[520px] lg:h-[640px]"
            />
          </MapCanvasErrorBoundary>

          {/* Mobile-Only Active Region Quick-Peek Bar (1-tap to open Bottom Sheet!) */}
          {activeRegion && (
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="lg:hidden w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl bg-white border border-emerald-900/25 shadow-xs flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.99] transition-transform"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-stone-900 truncate">
                    {selectedLivingPinTitle || activeRegion.unit.label}
                  </span>
                  {activeRegion.unit.key === geo.originUnit.key && !selectedLivingPinTitle && (
                    <span className="text-[11px] font-medium text-amber-800 shrink-0">
                      ★ Quê tổ
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-500 tabular-nums truncate">
                  {activeRegion.livingMembers.length} con cháu · {activeRegion.burialMembers.length} mộ phần
                </p>
              </div>
              <span className="min-h-[34px] px-3 rounded-xl bg-emerald-900 text-white text-xs font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                <span>Xem chi tiết</span>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>
          )}

          {/* Compact Overseas Countries Strip + Actionable Unmapped Link */}
          <div className="rounded-2xl bg-white border border-[#E7E2D8] p-3.5 sm:p-4 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                <Globe className="w-4 h-4 text-emerald-900 shrink-0" aria-hidden="true" />
                <span>
                  Hải ngoại ({geo.overseasRegions.reduce((s, r) => s + r.totalCount, 0)} thành viên ·{' '}
                  {geo.overseasRegions.length} quốc gia)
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
                  <span>Thiếu địa danh ({geo.unmappedMembers.length}) →</span>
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
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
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
          className={`lg:col-span-5 rounded-2xl bg-white border border-[#E7E2D8] p-3.5 sm:p-5 flex flex-col gap-3.5 lg:h-[756px] ${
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
                className="w-full min-h-[42px] pl-9 pr-9 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900 focus:outline-none focus:border-emerald-900"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto pr-0.5 min-h-[320px]">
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

      {/* Mobile Bottom Sheet (z-50 cleanly ABOVE AppShell z-40 mobile bottom nav!) */}
      {mobileSheetOpen && activeRegion && mobileTab === 'map' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chi tiết khu vực ${activeRegion.unit.label}`}
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-stone-950/45 backdrop-blur-[1.5px]"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="animate-slide-up relative bg-white rounded-t-3xl border-t border-[#DCD6CA] shadow-2xl max-h-[82dvh] flex flex-col pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-3 pb-2.5 px-4 flex items-center justify-between gap-2 border-b border-[#EFECE4] shrink-0">
              <div className="w-10 h-1 rounded-full bg-stone-300 absolute left-1/2 -translate-x-1/2 top-2" />
              <div className="flex items-center gap-2 pt-1.5 min-w-0">
                <span className="text-xs font-semibold text-emerald-900 truncate">
                  Chi tiết khu vực
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    setMobileTab('provinces');
                  }}
                  className="text-[11px] font-medium text-stone-600 underline underline-offset-2 shrink-0 cursor-pointer"
                >
                  Đổi tỉnh khác
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Đóng ngăn chi tiết"
                className="w-10 h-10 rounded-full bg-[#FAF8F4] text-stone-700 flex items-center justify-center cursor-pointer shrink-0"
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
            ? formatCleanLocationLabel(locationPicker.member.province) ||
              locationPicker.member.hometown ||
              ''
            : locationPicker?.mode === 'cemetery_batch'
            ? locationPicker.site.regionLabel
            : ''
        }
        initialLat={locationPicker?.mode === 'cemetery_batch' ? locationPicker.site.lat : null}
        initialLng={locationPicker?.mode === 'cemetery_batch' ? locationPicker.site.lng : null}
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
