import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Crosshair,
  Layers,
  Loader2,
  MapPin,
  Satellite,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  type PlaceSearchSuggestion,
  extractBurialGeoMeta,
  formatBurialPlaceWithPin,
  formatCleanLocationLabel,
  formatLivingLocationWithPin,
  matchGeoUnit,
  matchSubLocation,
  parseLivingLocationMeta,
  searchVietnamPlaces,
} from '../utils/clanMapGeo';
import {
  parseTwoTierLivingLocation,
  resolveWardCenterCoords,
} from '../utils/vnAdmin2025';
import { LIMITS } from '../utils/validation';
import { safeFlyTo } from '../utils/leafletSafe';
import { LivingLocationInput } from './LivingLocationInput';

export type LocationPickerMode = 'living' | 'burial' | 'cemetery_batch';

export interface LocationPickerConfirmResult {
  formattedValue: string;
  placeName: string;
  lat: number | null;
  lng: number | null;
  mapsLink: string;
  preserveExistingPins?: boolean;
}

interface LocationPinPickerModalProps {
  open: boolean;
  mode: LocationPickerMode;
  title: string;
  subtitle?: string;
  initialValue?: string;
  fallbackLocationHint?: string;
  initialLat?: number | null;
  initialLng?: number | null;
  affectedCount?: number;
  existingPinnedCount?: number;
  saving?: boolean;
  onClose: () => void;
  onConfirm: (result: LocationPickerConfirmResult) => Promise<void> | void;
}

const DEFAULT_VN_CENTER: [number, number] = [15.9, 106.8];

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Splits a clean Vietnamese location string into [wardOrArea, provinceName]
 * against the 2025 34-province list (e.g. "P. Vũng Tàu, TP. Hồ Chí Minh" -> ["P. Vũng Tàu", "TP. Hồ Chí Minh"]).
 */
function splitInitialLivingFields(rawClean: string): { wardOrArea: string; provinceName: string } {
  const parsed = parseTwoTierLivingLocation(rawClean);
  if (parsed.scope === 'overseas') {
    return { wardOrArea: parsed.overseasCity, provinceName: parsed.provinceLabel };
  }
  return {
    wardOrArea: parsed.wardName,
    provinceName: parsed.provinceLabel || rawClean.trim(),
  };
}

export const LocationPinPickerModal: React.FC<LocationPinPickerModalProps> = ({
  open,
  mode,
  title,
  subtitle,
  initialValue = '',
  fallbackLocationHint = '',
  initialLat = null,
  initialLng = null,
  affectedCount = 1,
  existingPinnedCount = 0,
  saving = false,
  onClose,
  onConfirm,
}) => {
  const isLiving = mode === 'living';
  const isBatch = mode === 'cemetery_batch';

  // Form states
  const [wardOrArea, setWardOrArea] = useState('');
  const [provinceName, setProvinceName] = useState('');
  const [includeLivingCoords, setIncludeLivingCoords] = useState(true);

  const [placeName, setPlaceName] = useState('');
  const [latText, setLatText] = useState('');
  const [lngText, setLngText] = useState('');
  const [mapsLink, setMapsLink] = useState('');
  const [preserveExistingPins, setPreserveExistingPins] = useState(true);

  // Map & search states
  const [basemap, setBasemap] = useState<'administrative' | 'satellite'>(
    isLiving ? 'administrative' : 'satellite'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSearchSuggestion[]>([]);
  const [locatingGps, setLocatingGps] = useState(false);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.LayerGroup | null>(null);
  const pinMarkerRef = useRef<L.Marker | null>(null);

  // Initialize form whenever modal opens
  useEffect(() => {
    if (!open) return;

    setErrorMsg(null);
    setAccuracyMeters(null);
    setLocatingGps(false);
    setSearchQuery('');
    setSuggestions([]);
    setPreserveExistingPins(true);
    setBasemap(mode === 'living' ? 'administrative' : 'satellite');

    if (mode === 'living') {
      const parsed = parseLivingLocationMeta(initialValue);
      const cleanLabel = parsed.displayLabel || formatCleanLocationLabel(fallbackLocationHint);
      const split = splitInitialLivingFields(cleanLabel);
      setWardOrArea(split.wardOrArea);
      setProvinceName(split.provinceName);
      setIncludeLivingCoords(parsed.hasCustomCoords || Boolean(split.wardOrArea));

      let startLat = parsed.lat ?? initialLat;
      let startLng = parsed.lng ?? initialLng;
      if (startLat === null || startLng === null) {
        const sub = matchSubLocation(cleanLabel);
        if (sub) {
          startLat = sub.lat;
          startLng = sub.lng;
        } else {
          const reg = matchGeoUnit(cleanLabel, 'vn_2025');
          if (reg && reg.unit.macroRegion !== 'nuoc_ngoai') {
            startLat = reg.legacyUnit.lat;
            startLng = reg.legacyUnit.lng;
          }
        }
      }
      setLatText(startLat !== null && Number.isFinite(startLat) ? startLat.toFixed(4) : '');
      setLngText(startLng !== null && Number.isFinite(startLng) ? startLng.toFixed(4) : '');
      setMapsLink('');
      setPlaceName(cleanLabel);
    } else {
      const meta = extractBurialGeoMeta(initialValue);
      const cleanPlace = meta.placeName || formatCleanLocationLabel(fallbackLocationHint);
      setPlaceName(cleanPlace);
      setMapsLink(meta.directUrl ?? '');

      let startLat = meta.lat ?? initialLat;
      let startLng = meta.lng ?? initialLng;
      if (startLat === null || startLng === null) {
        const sub = matchSubLocation(cleanPlace);
        if (sub) {
          startLat = sub.lat;
          startLng = sub.lng;
        }
      }
      setLatText(startLat !== null && Number.isFinite(startLat) ? startLat.toFixed(6) : '');
      setLngText(startLng !== null && Number.isFinite(startLng) ? startLng.toFixed(6) : '');
      setWardOrArea('');
      setProvinceName('');
    }
  }, [open, mode, initialValue, fallbackLocationHint, initialLat, initialLng]);

  const parsedCoords = useMemo(() => {
    const lat = Number(latText.trim());
    const lng = Number(lngText.trim());
    if (latText.trim() !== '' && lngText.trim() !== '' && isValidCoord(lat, lng)) {
      return { lat, lng };
    }
    return null;
  }, [latText, lngText]);

  const formattedPreview = useMemo(() => {
    if (isLiving) {
      return formatLivingLocationWithPin({
        wardOrArea,
        provinceName,
        lat: parsedCoords?.lat ?? null,
        lng: parsedCoords?.lng ?? null,
        includeCoords: includeLivingCoords,
      });
    }
    return formatBurialPlaceWithPin({
      existingBurialPlace: initialValue,
      customPlaceName: placeName,
      lat: parsedCoords?.lat,
      lng: parsedCoords?.lng,
      mapsLink: mapsLink.trim() || undefined,
    });
  }, [
    isLiving,
    wardOrArea,
    provinceName,
    includeLivingCoords,
    initialValue,
    placeName,
    parsedCoords,
    mapsLink,
  ]);

  const maxChars = isLiving ? LIMITS.provinceMax : LIMITS.burialPlaceMax;

  // Helper to update pin coords from map click/drag
  const applyCoordsFromMap = (lat: number, lng: number) => {
    const decimals = isLiving ? 4 : 6;
    setLatText(lat.toFixed(decimals));
    setLngText(lng.toFixed(decimals));
    if (isLiving) {
      setIncludeLivingCoords(true);
    } else {
      setMapsLink('');
    }
    setErrorMsg(null);
  };

  const applyCoordsRef = useRef(applyCoordsFromMap);
  applyCoordsRef.current = applyCoordsFromMap;

  // Initialize Leaflet Mini-Map when modal opens
  useEffect(() => {
    if (!open) return;
    const el = mapContainerRef.current;
    if (!el) return;

    const initialCenter: [number, number] = parsedCoords
      ? [parsedCoords.lat, parsedCoords.lng]
      : DEFAULT_VN_CENTER;
    const initialZoom = parsedCoords ? (isLiving ? 12 : 15) : 5;

    const map = L.map(el, {
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 4,
      maxZoom: 18,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    baseLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      applyCoordsRef.current(e.latlng.lat, e.latlng.lng);
    });

    const ro = new ResizeObserver(() => {
      if (el.clientWidth < 16 || el.clientHeight < 16) return;
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // ignore
      }
    });
    ro.observe(el);

    const timer = window.setTimeout(() => {
      if (el.clientWidth >= 16 && el.clientHeight >= 16) {
        try {
          map.invalidateSize({ animate: false });
        } catch {
          // ignore
        }
      }
    }, 160);

    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      pinMarkerRef.current = null;
    };
    // Intentionally initialize once per modal open session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Switch Esri ArcGIS Basemap (zero API key + OSM fallback)
  useEffect(() => {
    if (!open || !baseLayerRef.current) return;
    const group = baseLayerRef.current;
    group.clearLayers();

    let fallbackAttached = false;
    const attachOsmFallback = () => {
      if (fallbackAttached || !baseLayerRef.current) return;
      fallbackAttached = true;
      baseLayerRef.current.clearLayers();
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
        maxZoom: 19,
      }).addTo(baseLayerRef.current);
    };

    const attachErrorGuard = (tl: L.TileLayer) => {
      let errs = 0;
      tl.on('tileerror', () => {
        errs += 1;
        if (errs >= 4) attachOsmFallback();
      });
    };

    if (basemap === 'satellite') {
      const img = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Ảnh vệ tinh © Esri, Maxar', maxZoom: 18 }
      ).addTo(group);
      attachErrorGuard(img);

      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { attribution: '© Esri', maxZoom: 18, opacity: 0.94 }
      ).addTo(group);
    } else {
      const street = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        { attribution: '© Esri, OpenStreetMap', maxZoom: 18 }
      ).addTo(group);
      attachErrorGuard(street);
    }
  }, [open, basemap]);

  // Sync draggable pin marker whenever coordinates change
  useEffect(() => {
    if (!open || !mapRef.current) return;
    const map = mapRef.current;

    if (!parsedCoords) {
      if (pinMarkerRef.current) {
        pinMarkerRef.current.remove();
        pinMarkerRef.current = null;
      }
      return;
    }

    const pinColor = isLiving ? '#065f46' : '#92400e';
    const pinGlyph = isLiving ? '●' : '✦';
    const pinIcon = L.divIcon({
      className: 'clan-map-sovereignty-label',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);cursor:grab;">
          <div style="width:32px;height:32px;border-radius:9999px;background:${pinColor};color:#ffffff;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;">
            ${pinGlyph}
          </div>
          <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${pinColor};margin-top:-1px;"></div>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    if (pinMarkerRef.current) {
      pinMarkerRef.current.setLatLng([parsedCoords.lat, parsedCoords.lng]);
      pinMarkerRef.current.setIcon(pinIcon);
    } else {
      const marker = L.marker([parsedCoords.lat, parsedCoords.lng], {
        draggable: true,
        icon: pinIcon,
        zIndexOffset: 900,
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        applyCoordsRef.current(pos.lat, pos.lng);
      });
      pinMarkerRef.current = marker;
    }
  }, [open, parsedCoords, isLiving]);

  // Trigger place search
  const handleRunSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setErrorMsg(null);
    try {
      const res = await searchVietnamPlaces(q);
      setSuggestions(res);
      if (res.length === 0) {
        setErrorMsg('Không tìm thấy địa danh phù hợp. Anh/chị có thể chấm trực tiếp lên bản đồ.');
      }
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSuggestion = (item: PlaceSearchSuggestion) => {
    setSuggestions([]);
    setSearchQuery(item.label);
    const decimals = isLiving ? 4 : 6;
    setLatText(item.lat.toFixed(decimals));
    setLngText(item.lng.toFixed(decimals));
    setErrorMsg(null);

    if (isLiving) {
      const split = splitInitialLivingFields(item.label);
      if (split.wardOrArea) setWardOrArea(split.wardOrArea);
      if (split.provinceName) setProvinceName(split.provinceName);
      setIncludeLivingCoords(true);
    } else {
      if (!placeName.trim()) {
        setPlaceName(item.label);
      }
      setMapsLink('');
    }

    safeFlyTo(mapRef.current, item.lat, item.lng, isLiving ? 13 : 16, { duration: 0.6 });
  };

  const handleLivingInputChange = (nextVal: string) => {
    const p = parseTwoTierLivingLocation(nextVal);
    if (p.scope === 'overseas') {
      setWardOrArea(p.overseasCity);
      setProvinceName(p.provinceLabel);
    } else {
      setWardOrArea(p.wardName);
      setProvinceName(p.provinceLabel);
    }
  };

  const handleLivingLocationResolved = (info: {
    scope: 'vn' | 'overseas';
    provinceKey: string | null;
    provinceLabel: string;
    wardName: string;
  }) => {
    if (info.scope !== 'vn') return;
    const coords = resolveWardCenterCoords(info.wardName, info.provinceKey ?? undefined);
    if (coords) {
      const targetZoom = info.wardName ? 12 : 9;
      safeFlyTo(mapRef.current, coords.lat, coords.lng, targetZoom, { duration: 0.55 });
      if (info.wardName) {
        setLatText(coords.lat.toFixed(4));
        setLngText(coords.lng.toFixed(4));
        setIncludeLivingCoords(true);
      }
    }
  };

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('Trình duyệt không hỗ trợ định vị GPS. Anh/chị có thể chấm trực tiếp lên bản đồ.');
      return;
    }
    setLocatingGps(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const decimals = isLiving ? 4 : 6;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLatText(lat.toFixed(decimals));
        setLngText(lng.toFixed(decimals));
        setAccuracyMeters(Math.round(pos.coords.accuracy));
        if (isLiving) {
          setIncludeLivingCoords(true);
        } else {
          setMapsLink('');
        }
        safeFlyTo(mapRef.current, lat, lng, isLiving ? 14 : 17, { duration: 0.65 });
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMsg(
            'Thiết bị đang chặn quyền Vị trí. Hãy bật quyền Vị trí hoặc chấm trực tiếp lên bản đồ bên dưới.'
          );
        } else if (err.code === err.TIMEOUT) {
          setErrorMsg('Tín hiệu GPS quá thời gian chờ. Anh/chị hãy chấm thẳng lên ảnh vệ tinh.');
        } else {
          setErrorMsg('Không lấy được GPS hiện tại. Anh/chị có thể chấm trực tiếp lên bản đồ.');
        }
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 }
    );
  };

  const handleSubmit = async () => {
    if (!formattedPreview.trim()) {
      setErrorMsg(
        isLiving
          ? 'Vui lòng chọn Tỉnh/Thành hoặc nhập Phường/Xã trước khi lưu.'
          : 'Vui lòng nhập tên khu mộ, chấm bản đồ, lấy GPS hoặc dán link Google Maps.'
      );
      return;
    }
    setErrorMsg(null);
    try {
      await onConfirm({
        formattedValue: formattedPreview,
        placeName: isLiving
          ? formatCleanLocationLabel([wardOrArea.trim(), provinceName.trim()].filter(Boolean).join(', '))
          : placeName.trim(),
        lat: parsedCoords?.lat ?? null,
        lng: parsedCoords?.lng ?? null,
        mapsLink: mapsLink.trim(),
        preserveExistingPins: isBatch ? preserveExistingPins : undefined,
      });
    } catch {
      setErrorMsg('Không thể lưu dữ liệu lúc này. Vui lòng kiểm tra quyền sửa hồ sơ và thử lại.');
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-0 sm:p-4"
      onClick={() => !saving && onClose()}
    >
      <div
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-[#DCD6CA] shadow-2xl overflow-hidden animate-slide-up flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#EFECE4] flex items-start justify-between gap-3 shrink-0 bg-[#FAF8F4]">
          <div className="min-w-0">
            <p className={`text-xs font-semibold ${isLiving ? 'text-emerald-900' : 'text-amber-900'}`}>
              {isLiving
                ? 'Địa danh 2 cấp (Phường/Xã — 34 Tỉnh/TP 2025)'
                : isBatch
                ? `Ghim GPS hàng loạt cho cả khu mộ (${affectedCount} phần mộ)`
                : 'Định vị mộ phần chính xác (Vệ tinh & GPS)'}
            </p>
            <h3 className="font-serif text-lg font-semibold text-stone-900 mt-0.5 truncate">
              {title}
            </h3>
            {subtitle && <p className="text-xs text-stone-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Đóng hộp thoại định vị bản đồ"
            className="w-9 h-9 rounded-xl bg-white border border-[#DCD6CA] text-stone-600 flex items-center justify-center hover:bg-stone-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Quick Search Bar for 3,321 Wards/Communes/Cemeteries */}
          <div className="relative">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleRunSearch();
                    }
                  }}
                  placeholder={
                    isLiving
                      ? 'Tìm Phường/Xã (VD: P. Vũng Tàu, Thủ Dầu Một, Xã Vạn An...)'
                      : 'Tìm nghĩa trang, xã/phường (VD: Nghĩa trang Văn Điển, Nam Đàn...)'
                  }
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                />
              </div>
              <button
                type="button"
                disabled={searching || searchQuery.trim().length < 2}
                onClick={() => handleRunSearch()}
                className="min-h-[42px] px-4 rounded-xl bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                {searching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Tìm điểm</span>
              </button>
            </div>

            {suggestions.length > 0 && (
              <div className="mt-1.5 rounded-xl border border-[#DCD6CA] bg-white shadow-lg divide-y divide-[#EFECE4] overflow-hidden max-h-52 overflow-y-auto">
                {suggestions.map((s, idx) => (
                  <button
                    key={`${s.label}-${idx}`}
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#FAF8F4] flex items-start justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 truncate">{s.label}</p>
                      <p className="text-[11px] text-stone-500 truncate mt-0.5">{s.detail}</p>
                    </div>
                    <span className="text-[10.5px] font-mono text-emerald-900 shrink-0">
                      {s.lat.toFixed(3)}, {s.lng.toFixed(3)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Mini Leaflet Map (Click or Drag Pin!) */}
          <div className="space-y-1.5">
            <div className="relative rounded-2xl overflow-hidden border border-[#DCD6CA] bg-[#E8EDF0]">
              <div
                ref={mapContainerRef}
                className="clan-leaflet-container w-full h-[230px] sm:h-[265px]"
                role="region"
                aria-label="Bản đồ chấm chọn vị trí"
              />

              {/* Floating Basemap Toggle */}
              <div className="absolute top-2.5 right-2.5 z-[25] flex items-center gap-1 p-1 rounded-xl bg-white/94 backdrop-blur-md border border-[#DCD6CA] shadow-sm">
                <button
                  type="button"
                  onClick={() => setBasemap('administrative')}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    basemap === 'administrative'
                      ? 'bg-emerald-900 text-white'
                      : 'text-stone-700 hover:bg-[#FAF8F4]'
                  }`}
                >
                  <Layers className="w-3 h-3" aria-hidden="true" />
                  <span>Đường phố</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBasemap('satellite')}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    basemap === 'satellite'
                      ? 'bg-emerald-900 text-white'
                      : 'text-stone-700 hover:bg-[#FAF8F4]'
                  }`}
                >
                  <Satellite className="w-3 h-3" aria-hidden="true" />
                  <span>Vệ tinh</span>
                </button>
              </div>

              {/* Instruction Hint Overlay */}
              <div className="absolute bottom-2.5 left-2.5 z-[25] px-2.5 py-1 rounded-lg bg-stone-900/82 text-[#FAF8F4] text-[11px] backdrop-blur-xs pointer-events-none">
                Chạm lên bản đồ hoặc kéo thả ghim để chọn đúng vị trí
              </div>
            </div>

            {/* 1-Tap Live GPS Capture Button */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={locatingGps}
                onClick={handleCaptureGps}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                  isLiving
                    ? 'border border-emerald-900/30 bg-emerald-950/[0.05] text-emerald-950 hover:bg-emerald-950/10'
                    : 'bg-amber-900 text-white hover:bg-amber-800 shadow-xs'
                }`}
              >
                {locatingGps ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Đang lấy tín hiệu GPS...</span>
                  </>
                ) : (
                  <>
                    <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isLiving
                        ? 'Lấy vị trí khu vực hiện tại của tôi'
                        : 'Lấy GPS hiện tại (Tôi đang đứng tại mộ)'}
                    </span>
                  </>
                )}
              </button>

              {parsedCoords && (
                <button
                  type="button"
                  onClick={() => {
                    setLatText('');
                    setLngText('');
                    setAccuracyMeters(null);
                  }}
                  className="text-xs text-stone-500 hover:text-rose-700 hover:underline cursor-pointer"
                >
                  Xóa ghim tọa độ
                </button>
              )}
            </div>

            {accuracyMeters !== null && (
              <p className="text-xs text-emerald-900 font-medium flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Đã bắt tín hiệu GPS với sai số khoảng ±{accuracyMeters} mét.</span>
              </p>
            )}
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          {/* MODE-SPECIFIC FIELDS */}
          {isLiving ? (
            <div className="space-y-3.5">
              <LivingLocationInput
                id="modal-living-2tier"
                label="Chọn địa danh 2 cấp chuẩn (34 Tỉnh/TP & 3.321 Phường/Xã 2025)"
                value={[wardOrArea.trim(), provinceName.trim()].filter(Boolean).join(', ')}
                onChange={handleLivingInputChange}
                onLocationResolved={handleLivingLocationResolved}
                hideMapButton
              />

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeLivingCoords}
                  onChange={(e) => setIncludeLivingCoords(e.target.checked)}
                  className="mt-0.5 rounded border-stone-300 text-emerald-900 focus:ring-emerald-800"
                />
                <div className="text-xs text-stone-700 leading-relaxed">
                  <span className="font-semibold text-stone-900 block">
                    Gắn kèm tọa độ khu vực Phường/Xã lên bản đồ
                  </span>
                  <span>
                    Giúp hiển thị đúng vị trí thực tế khi phóng to các tỉnh sáp nhập (ví dụ P. Vũng Tàu tách biệt với trung tâm Sài Gòn).
                  </span>
                </div>
              </label>

              <p className="text-[11.5px] text-stone-500 flex items-start gap-1.5 leading-snug">
                <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Bảo mật gia đình: Bản đồ chỉ lưu và hiển thị ở mức Phường/Xã chung; địa chỉ số nhà chi tiết vẫn nằm riêng trong mục riêng tư của hồ sơ.
                </span>
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700 block">
                  Tên nghĩa trang / Khu mộ &amp; Xã/Phường, Tỉnh/TP
                </label>
                <input
                  type="text"
                  value={placeName}
                  onChange={(e) => setPlaceName(e.target.value)}
                  placeholder="VD: Nghĩa trang Đồi Tranh, Xã Vạn An, Nghệ An"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700 block">Vĩ độ (Lat)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={latText}
                    onChange={(e) => {
                      setLatText(e.target.value);
                      setMapsLink('');
                    }}
                    placeholder="18.702100"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-xs font-mono text-stone-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700 block">Kinh độ (Lng)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={lngText}
                    onChange={(e) => {
                      setLngText(e.target.value);
                      setMapsLink('');
                    }}
                    placeholder="105.502300"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-xs font-mono text-stone-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700 block">
                  Hoặc dán link chia sẻ từ Google Maps (tùy chọn)
                </label>
                <input
                  type="url"
                  value={mapsLink}
                  onChange={(e) => setMapsLink(e.target.value)}
                  placeholder="https://maps.app.goo.gl/..."
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-xs text-stone-900"
                />
              </div>

              {isBatch && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-800/25 bg-amber-50/55 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveExistingPins}
                    onChange={(e) => setPreserveExistingPins(e.target.checked)}
                    className="mt-0.5 rounded border-stone-300 text-amber-900 focus:ring-amber-800"
                  />
                  <div className="text-xs text-stone-700 leading-relaxed">
                    <span className="font-semibold text-stone-900 block">
                      Giữ nguyên tọa độ riêng của các phần mộ đã ghim trước đó
                    </span>
                    <span>
                      {existingPinnedCount > 0
                        ? `Hiện có ${existingPinnedCount}/${affectedCount} phần mộ đã có GPS riêng sẽ được bảo toàn nếu tích chọn.`
                        : `Áp dụng tọa độ nghĩa trang này cho toàn bộ ${affectedCount} phần mộ trong nhóm.`}
                    </span>
                  </div>
                </label>
              )}
            </div>
          )}

          {/* Storage Preview */}
          <div className="rounded-xl bg-[#FAF8F4] border border-[#E7E2D8] p-3 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-stone-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                <span>
                  {isLiving ? 'Dữ liệu lưu vào mục Tỉnh / Khu vực sinh sống' : 'Dữ liệu lưu vào mục Nơi an táng'}
                </span>
              </span>
              <span className="font-mono tabular-nums">
                {formattedPreview.length}/{maxChars}
              </span>
            </div>
            <p className="text-xs text-stone-800 break-all font-medium">
              {formattedPreview || '—'}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#EFECE4] bg-[#FAF8F4] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-[#DCD6CA] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving || !formattedPreview.trim()}
            onClick={handleSubmit}
            className="min-h-[40px] px-5 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>
              {isLiving
                ? 'Áp dụng vị trí sinh sống'
                : isBatch
                ? `Lưu GPS cho khu mộ`
                : 'Lưu vị trí mộ phần'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
