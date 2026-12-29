import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Globe,
  MapPin,
  X,
} from 'lucide-react';
import {
  type OfficialWardSearchResult,
  formatStandardLivingLocation,
  getWardsForProvince2025,
  matchOfficialWardInProvince,
  parseTwoTierLivingLocation,
  searchOfficialWards2025,
  searchProvincesAndCountries,
} from '../utils/vnAdmin2025';
import { VIETNAM_34_PROVINCES_2025 } from '../utils/clanMapGeo';

interface LivingLocationInputProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onOpenMapPicker?: () => void;
  /** Optional callback when user selects an official province/ward with known coordinates (used inside LocationPinPickerModal) */
  onLocationResolved?: (info: {
    scope: 'vn' | 'overseas';
    provinceKey: string | null;
    provinceLabel: string;
    wardName: string;
  }) => void;
  hideMapButton?: boolean;
  className?: string;
}

export const LivingLocationInput: React.FC<LivingLocationInputProps> = ({
  id = 'living-location-province',
  label = 'Nơi ở hiện nay (2 cấp chuẩn 2025)',
  value,
  onChange,
  onOpenMapPicker,
  onLocationResolved,
  hideMapButton = false,
  className = '',
}) => {
  const parsed = useMemo(() => parseTwoTierLivingLocation(value), [value]);

  const [scope, setScope] = useState<'vn' | 'overseas'>(
    parsed.scope === 'overseas' ? 'overseas' : 'vn'
  );
  const [provinceQuery, setProvinceQuery] = useState(parsed.provinceLabel);
  const [selectedProvinceKey, setSelectedProvinceKey] = useState<string | null>(
    parsed.provinceKey
  );
  const [wardQuery, setWardQuery] = useState(
    parsed.scope === 'overseas' ? parsed.overseasCity : parsed.wardName
  );

  const [provDropdownOpen, setProvDropdownOpen] = useState(false);
  const [wardDropdownOpen, setWardDropdownOpen] = useState(false);

  const provBoxRef = useRef<HTMLDivElement | null>(null);
  const wardBoxRef = useRef<HTMLDivElement | null>(null);

  // Sync local inputs when parent `value` changes externally (e.g., from Map Picker or switching edited member)
  const lastEmittedRef = useRef<string>(value);
  useEffect(() => {
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    const p = parseTwoTierLivingLocation(value);
    setScope(p.scope === 'overseas' ? 'overseas' : 'vn');
    setSelectedProvinceKey(p.provinceKey);
    setProvinceQuery(p.provinceLabel);
    setWardQuery(p.scope === 'overseas' ? p.overseasCity : p.wardName);
  }, [value]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (provBoxRef.current && !provBoxRef.current.contains(target)) {
        setProvDropdownOpen(false);
      }
      if (wardBoxRef.current && !wardBoxRef.current.contains(target)) {
        setWardDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const emitFormatted = (params: {
    nextScope: 'vn' | 'overseas';
    nextProvKey: string | null;
    nextProvLabel: string;
    nextWardOrCity: string;
    keepExistingCoords?: boolean;
  }) => {
    const formatted = formatStandardLivingLocation({
      scope: params.nextScope,
      provinceLabel: params.nextProvLabel,
      wardName: params.nextScope === 'vn' ? params.nextWardOrCity : '',
      overseasCity: params.nextScope === 'overseas' ? params.nextWardOrCity : '',
      lat: params.keepExistingCoords ? parsed.lat : null,
      lng: params.keepExistingCoords ? parsed.lng : null,
      includeCoords: Boolean(params.keepExistingCoords && parsed.hasCustomCoords),
    });
    lastEmittedRef.current = formatted;
    onChange(formatted);
    onLocationResolved?.({
      scope: params.nextScope,
      provinceKey: params.nextProvKey,
      provinceLabel: params.nextProvLabel,
      wardName: params.nextScope === 'vn' ? params.nextWardOrCity : '',
    });
  };

  const provinceOptions = useMemo(
    () => searchProvincesAndCountries(provinceQuery, scope),
    [provinceQuery, scope]
  );

  const wardSuggestions = useMemo(() => {
    if (scope !== 'vn') return [];
    return searchOfficialWards2025(wardQuery, selectedProvinceKey ?? undefined, 30);
  }, [scope, wardQuery, selectedProvinceKey]);

  const wardCountForSelectedProvince = useMemo(
    () => (selectedProvinceKey ? getWardsForProvince2025(selectedProvinceKey).length : 3321),
    [selectedProvinceKey]
  );

  const handleSwitchScope = (nextScope: 'vn' | 'overseas') => {
    if (nextScope === scope) return;
    setScope(nextScope);
    setSelectedProvinceKey(null);
    setProvinceQuery('');
    setWardQuery('');
    setProvDropdownOpen(false);
    setWardDropdownOpen(false);
    emitFormatted({
      nextScope,
      nextProvKey: null,
      nextProvLabel: '',
      nextWardOrCity: '',
      keepExistingCoords: false,
    });
  };

  const handlePickProvince = (opt: { key: string; label: string }) => {
    const provinceChanged = opt.key !== selectedProvinceKey;
    setSelectedProvinceKey(opt.key);
    setProvinceQuery(opt.label);
    setProvDropdownOpen(false);

    // If province changed, reset ward if it doesn't belong to the new province
    let nextWard = wardQuery;
    if (provinceChanged && scope === 'vn' && wardQuery.trim()) {
      const stillValid = matchOfficialWardInProvince(wardQuery, opt.key, true);
      nextWard = stillValid ?? '';
      setWardQuery(nextWard);
    }

    emitFormatted({
      nextScope: scope,
      nextProvKey: opt.key,
      nextProvLabel: opt.label,
      nextWardOrCity: nextWard,
      keepExistingCoords: !provinceChanged,
    });
  };

  const handlePickWard = (item: OfficialWardSearchResult) => {
    const provinceChanged = item.provinceKey !== selectedProvinceKey;
    setSelectedProvinceKey(item.provinceKey);
    setProvinceQuery(item.provinceLabel);
    setWardQuery(item.wardName);
    setWardDropdownOpen(false);

    emitFormatted({
      nextScope: 'vn',
      nextProvKey: item.provinceKey,
      nextProvLabel: item.provinceLabel,
      nextWardOrCity: item.wardName,
      keepExistingCoords: !provinceChanged && item.wardName === parsed.wardName,
    });
  };

  const handleProvinceInputChange = (rawText: string) => {
    setProvinceQuery(rawText);
    setProvDropdownOpen(true);
    // Check exact province match
    const exact = VIETNAM_34_PROVINCES_2025.find(
      (p) => p.label.toLowerCase() === rawText.trim().toLowerCase()
    );
    const nextKey = scope === 'vn' ? exact?.key ?? null : null;
    setSelectedProvinceKey(nextKey);
    emitFormatted({
      nextScope: scope,
      nextProvKey: nextKey,
      nextProvLabel: rawText,
      nextWardOrCity: wardQuery,
      keepExistingCoords: false,
    });
  };

  const handleWardInputChange = (rawText: string) => {
    setWardQuery(rawText);
    if (scope === 'vn') {
      setWardDropdownOpen(true);
    }
    emitFormatted({
      nextScope: scope,
      nextProvKey: selectedProvinceKey,
      nextProvLabel: provinceQuery,
      nextWardOrCity: rawText,
      keepExistingCoords: false,
    });
  };

  const handleClearAll = () => {
    setSelectedProvinceKey(null);
    setProvinceQuery('');
    setWardQuery('');
    emitFormatted({
      nextScope: scope,
      nextProvKey: null,
      nextProvLabel: '',
      nextWardOrCity: '',
      keepExistingCoords: false,
    });
  };

  const handleClearCoordsOnly = () => {
    emitFormatted({
      nextScope: scope,
      nextProvKey: selectedProvinceKey,
      nextProvLabel: provinceQuery,
      nextWardOrCity: wardQuery,
      keepExistingCoords: false,
    });
  };

  const isOfficialMatch =
    scope === 'vn' &&
    Boolean(selectedProvinceKey) &&
    Boolean(wardQuery.trim()) &&
    Boolean(matchOfficialWardInProvince(wardQuery, selectedProvinceKey!, true));

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* Header Row: Label + Scope Toggle + Optional Map Pin Button */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <label htmlFor={id} className="text-xs font-medium text-stone-700">
          {label}
        </label>

        <div className="flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Phạm vi địa lý"
            className="inline-flex items-center rounded-md border border-[#DCD6CA] bg-[#FAF8F4] p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => handleSwitchScope('vn')}
              className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors whitespace-nowrap ${
                scope === 'vn'
                  ? 'bg-emerald-900 text-white'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Việt Nam
            </button>
            <button
              type="button"
              onClick={() => handleSwitchScope('overseas')}
              className={`px-2 py-0.5 rounded font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                scope === 'overseas'
                  ? 'bg-emerald-900 text-white'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Globe className="w-3 h-3" aria-hidden="true" />
              <span>Hải ngoại</span>
            </button>
          </div>

          {!hideMapButton && onOpenMapPicker && (
            <button
              type="button"
              onClick={onOpenMapPicker}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-900/25 bg-emerald-950/[0.04] text-emerald-950 text-[11px] font-medium hover:bg-emerald-950/10 cursor-pointer whitespace-nowrap"
            >
              <MapPin className="w-3 h-3" aria-hidden="true" />
              <span>Chấm bản đồ</span>
            </button>
          )}
        </div>
      </div>

      {/* 2-Tier Input Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {/* Tier 1: Province (34 units 2025) or Overseas Country */}
        <div ref={provBoxRef} className="relative">
          <div className="relative">
            <input
              id={id}
              type="text"
              value={provinceQuery}
              onFocus={() => setProvDropdownOpen(true)}
              onChange={(e) => handleProvinceInputChange(e.target.value)}
              placeholder={
                scope === 'vn'
                  ? 'Cấp 1: Chọn Tỉnh / TP (34 đơn vị 2025)...'
                  : 'Chọn Quốc gia (Mỹ, Úc, Nhật...)'
              }
              autoComplete="off"
              className="w-full min-h-[40px] pl-3 pr-8 rounded-lg border border-[#D8D1C4] bg-white text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setProvDropdownOpen((o) => !o)}
              aria-label="Mở danh sách Tỉnh/Thành"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {provDropdownOpen && (
            <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-xl border border-[#DCD6CA] bg-white shadow-xl max-h-56 overflow-y-auto divide-y divide-[#F3EFE6]">
              {provinceOptions.length === 0 ? (
                <p className="px-3 py-2.5 text-xs text-stone-500">
                  Không tìm thấy trong danh mục — vẫn có thể nhập tự do.
                </p>
              ) : (
                provinceOptions.map((opt) => {
                  const active = opt.key === selectedProvinceKey;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handlePickProvince(opt);
                      }}
                      className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                        active ? 'bg-emerald-950/[0.07]' : 'hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900 truncate">
                          {opt.label}
                        </p>
                        {opt.mergedHint && (
                          <p className="text-[10.5px] text-stone-500 truncate mt-0.5">
                            {opt.mergedHint}
                          </p>
                        )}
                      </div>
                      {active && <Check className="w-3.5 h-3.5 text-emerald-900 shrink-0 mt-0.5" />}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Tier 2: Official Ward/Commune/Special Zone (auto-filtered by Province OR reverse-search across 3,321) */}
        <div ref={wardBoxRef} className="relative">
          <div className="relative">
            <input
              type="text"
              value={wardQuery}
              onFocus={() => scope === 'vn' && setWardDropdownOpen(true)}
              onChange={(e) => handleWardInputChange(e.target.value)}
              placeholder={
                scope === 'vn'
                  ? selectedProvinceKey
                    ? `Cấp 2: Phường/Xã (${wardCountForSelectedProvince} đơn vị — tùy chọn)`
                    : 'Cấp 2: Gõ Phường/Xã (tự điền Tỉnh)...'
                  : 'Thành phố / Bang (tùy chọn, VD: Sydney)'
              }
              autoComplete="off"
              className="w-full min-h-[40px] pl-3 pr-8 rounded-lg border border-[#D8D1C4] bg-white text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
            />
            {wardQuery ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => handleWardInputChange('')}
                aria-label="Xóa Phường/Xã"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : scope === 'vn' ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setWardDropdownOpen((o) => !o)}
                aria-label="Mở danh sách Phường/Xã chuẩn 2025"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          {scope === 'vn' && wardDropdownOpen && (
            <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-xl border border-[#DCD6CA] bg-white shadow-xl max-h-60 overflow-y-auto divide-y divide-[#F3EFE6]">
              <div className="px-3 py-1.5 bg-[#FAF8F4] text-[10.5px] text-stone-500 flex items-center justify-between gap-2 sticky top-0">
                <span>
                  {selectedProvinceKey
                    ? `Danh mục chuẩn 2025 (${wardCountForSelectedProvince} Phường/Xã)`
                    : 'Gõ tên Phường/Xã để tìm nhanh toàn quốc (3.321 đơn vị)'}
                </span>
                {wardQuery && (
                  <span className="font-mono text-stone-400">{wardSuggestions.length}</span>
                )}
              </div>

              {wardSuggestions.length === 0 ? (
                <p className="px-3 py-2.5 text-xs text-stone-500">
                  {wardQuery.trim()
                    ? 'Chưa khớp tên Phường/Xã chuẩn 2025 — vẫn có thể giữ nguyên nội dung vừa nhập.'
                    : 'Hãy chọn Tỉnh/TP ở ô bên trái hoặc gõ tên Phường/Xã để tìm ngay.'}
                </p>
              ) : (
                wardSuggestions.map((item) => (
                  <button
                    key={`${item.provinceKey}__${item.wardName}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handlePickWard(item);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-[#FAF8F4] flex items-start justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 truncate">
                        {item.wardName}
                      </p>
                      <p className="text-[10.5px] text-stone-500 truncate mt-0.5">
                        {item.provinceLabel}
                        {item.hint ? ` · ${item.hint}` : ''}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Subtle Soft-Enforcement Status Line */}
      {(provinceQuery.trim() || wardQuery.trim() || parsed.hasCustomCoords) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] leading-snug pt-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            {scope === 'vn' && isOfficialMatch && (
              <span className="inline-flex items-center gap-1 text-emerald-900 font-medium">
                <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Chuẩn 2 cấp 2025</span>
              </span>
            )}
            {scope === 'vn' && selectedProvinceKey && !wardQuery.trim() && (
              <span className="text-stone-500">
                Đã chuẩn cấp Tỉnh · có thể bổ sung Phường/Xã hoặc để trống
              </span>
            )}
            {scope === 'vn' && wardQuery.trim() && !isOfficialMatch && (
              <span className="inline-flex items-center gap-1 text-amber-800">
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Địa danh nhập tự do (nên chọn trong danh sách gợi ý để thống kê gộp chuẩn)</span>
              </span>
            )}
            {parsed.hasCustomCoords && (
              <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Có ghim bản đồ</span>
                <button
                  type="button"
                  onClick={handleClearCoordsOnly}
                  className="text-stone-400 hover:text-rose-700 underline ml-0.5 cursor-pointer"
                >
                  gỡ ghim
                </button>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleClearAll}
            className="text-stone-400 hover:text-stone-700 hover:underline cursor-pointer shrink-0"
          >
            Xóa
          </button>
        </div>
      )}
    </div>
  );
};
