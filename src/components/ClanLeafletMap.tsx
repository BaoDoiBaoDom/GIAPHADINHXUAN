import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Compass,
  Layers,
  LocateFixed,
  Minus,
  Plus,
  Route,
  Satellite,
} from 'lucide-react';
import type {
  EnhancedMapRegionSummary,
  GeoUnit,
  LivingAreaPin,
  MigrationArc,
  ParsedBurialGeo,
} from '../utils/clanMapGeo';
import type { Member } from '../types/genealogy';
import { escapeHtml } from '../utils/v54Tools';
import {
  isFiniteLatLng,
  safeFlyTo,
  safeFlyToBounds,
  supportsHoverTooltips,
} from '../utils/leafletSafe';

export type MapBasemapStyle = 'administrative' | 'satellite' | 'heritage';
export type ClanMapLayer = 'all' | 'living' | 'burial' | 'migration';

export interface MapFocusRequest {
  lat: number;
  lng: number;
  zoom: number;
  nonce: number;
}

interface ExactGravePinItem {
  member: Member;
  geo: ParsedBurialGeo;
  regionLabel: string;
  lunarLabel: string;
}

interface ClanLeafletMapProps {
  regions: EnhancedMapRegionSummary[];
  livingAreaPins?: LivingAreaPin[];
  exactGravePins: ExactGravePinItem[];
  originUnit: GeoUnit;
  migrationArcs: MigrationArc[];
  layer: ClanMapLayer;
  selectedRegionKey: string | null;
  focusRequest: MapFocusRequest | null;
  basemap: MapBasemapStyle;
  onBasemapChange: (style: MapBasemapStyle) => void;
  onSelectRegion: (regionKey: string) => void;
  onSelectLivingArea?: (pin: LivingAreaPin) => void;
  onSelectGraveMember: (member: Member) => void;
  heightClassName?: string;
}

const VIETNAM_DEFAULT_CENTER: [number, number] = [15.9, 106.8];
const VIETNAM_DEFAULT_ZOOM = 5;

function createQuadraticArcPoints(
  from: [number, number],
  to: [number, number],
  steps = 28
): [number, number][] {
  const [lat1, lng1] = from;
  const [lat2, lng2] = to;
  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  const dist = Math.hypot(dLat, dLng);
  // Gently bend arcs eastward toward the sea so Vietnam's S-curve stays legible
  const bendFactor = Math.min(2.6, Math.max(0.45, dist * 0.24));
  const midLat = (lat1 + lat2) / 2;
  const midLng = (lng1 + lng2) / 2 + bendFactor * (dLat <= 0 ? 1 : 0.75);

  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const lat = inv * inv * lat1 + 2 * inv * t * midLat + t * t * lat2;
    const lng = inv * inv * lng1 + 2 * inv * t * midLng + t * t * lng2;
    pts.push([lat, lng]);
  }
  return pts;
}

function getRegionCountForLayer(r: EnhancedMapRegionSummary, layer: ClanMapLayer): number {
  if (layer === 'living') return r.livingMembers.length;
  if (layer === 'burial') return r.burialMembers.length;
  return r.totalCount;
}

export const ClanLeafletMap: React.FC<ClanLeafletMapProps> = ({
  regions,
  livingAreaPins = [],
  exactGravePins,
  originUnit,
  migrationArcs,
  layer,
  selectedRegionKey,
  focusRequest,
  basemap,
  onBasemapChange,
  onSelectRegion,
  onSelectLivingArea,
  onSelectGraveMember,
  heightClassName = 'h-[430px] sm:h-[520px] lg:h-[660px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const overlayLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const pendingFocusRafRef = useRef<number | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(VIETNAM_DEFAULT_ZOOM);
  const [layoutTick, setLayoutTick] = useState<number>(0);

  const onSelectRegionRef = useRef(onSelectRegion);
  const onSelectLivingAreaRef = useRef(onSelectLivingArea);
  const onSelectGraveRef = useRef(onSelectGraveMember);
  onSelectRegionRef.current = onSelectRegion;
  onSelectLivingAreaRef.current = onSelectLivingArea;
  onSelectGraveRef.current = onSelectGraveMember;

  // 1. Initialize Leaflet Map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: VIETNAM_DEFAULT_CENTER,
      zoom: VIETNAM_DEFAULT_ZOOM,
      minZoom: 4,
      maxZoom: 18,
      zoomControl: false,
      scrollWheelZoom: true,
      worldCopyJump: false,
      maxBounds: [
        [2.0, 94.0],
        [28.5, 122.0],
      ],
      maxBoundsViscosity: 0.75,
    });

    baseLayerGroupRef.current = L.layerGroup().addTo(map);
    overlayLayerGroupRef.current = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      const z = map.getZoom();
      if (Number.isFinite(z)) {
        setZoomLevel(z);
      }
    });

    mapRef.current = map;

    let lastValidWidth = el.clientWidth;
    let lastValidHeight = el.clientHeight;

    const ro = new ResizeObserver(() => {
      // CRITICAL: Never call invalidateSize() while the container is display:none (0x0)
      // on mobile tab switches, which would reset map._size to 0x0 and cause flyTo NaN crashes.
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 16 || h < 16) return;
      if (Math.abs(w - lastValidWidth) < 2 && Math.abs(h - lastValidHeight) < 2) return;
      lastValidWidth = w;
      lastValidHeight = h;
      try {
        map.invalidateSize({ animate: false });
        setLayoutTick((t) => t + 1);
      } catch {
        // Ignore transient resize errors during unmount
      }
    });
    ro.observe(el);

    // Ensure crisp layout & clustering after initial paint
    const timer = window.setTimeout(() => {
      if (el.clientWidth >= 16 && el.clientHeight >= 16) {
        try {
          map.invalidateSize({ animate: false });
          setLayoutTick((t) => t + 1);
        } catch {
          // ignore
        }
      }
    }, 140);

    return () => {
      window.clearTimeout(timer);
      if (pendingFocusRafRef.current !== null) {
        window.cancelAnimationFrame(pendingFocusRafRef.current);
        pendingFocusRafRef.current = null;
      }
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      baseLayerGroupRef.current = null;
      overlayLayerGroupRef.current = null;
    };
  }, []);

  // 2. Switch Basemap Tile Layer (100% Free, Zero-API-Key Esri ArcGIS World Tiles + OSM Fallback)
  useEffect(() => {
    const group = baseLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    let fallbackAttached = false;
    const attachOsmFallback = () => {
      if (fallbackAttached || !baseLayerGroupRef.current) return;
      fallbackAttached = true;
      baseLayerGroupRef.current.clearLayers();
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(baseLayerGroupRef.current);
    };

    const attachErrorGuard = (layerInstance: L.TileLayer) => {
      let errCount = 0;
      layerInstance.on('tileerror', () => {
        errCount += 1;
        if (errCount >= 4) {
          attachOsmFallback();
        }
      });
    };

    if (basemap === 'satellite') {
      const imagery = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Ảnh vệ tinh © Esri, Maxar, Earthstar Geographics',
          maxZoom: 18,
        }
      ).addTo(group);
      attachErrorGuard(imagery);

      // Esri native boundaries & place-name reference labels over satellite imagery
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '© Esri',
          maxZoom: 18,
          opacity: 0.94,
        }
      ).addTo(group);
    } else if (basemap === 'heritage') {
      const lightBase = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '© Esri, HERE, Garmin, OpenStreetMap',
          maxZoom: 16,
        }
      ).addTo(group);
      attachErrorGuard(lightBase);

      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 16,
          opacity: 0.95,
        }
      ).addTo(group);
    } else {
      const streetMap = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '© Esri, OpenStreetMap contributors',
          maxZoom: 18,
        }
      ).addTo(group);
      attachErrorGuard(streetMap);
    }
  }, [basemap]);

  // 3. Respond to imperative focus requests safely (crash-proof when un-hiding map on mobile!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusRequest) return;
    if (pendingFocusRafRef.current !== null) {
      window.cancelAnimationFrame(pendingFocusRafRef.current);
      pendingFocusRafRef.current = null;
    }

    const mode = safeFlyTo(map, focusRequest.lat, focusRequest.lng, focusRequest.zoom, {
      duration: 0.6,
      easeLinearity: 0.25,
    });

    // If map was just revealed from display:none on mobile, re-sync size & center on next frame
    if (mode === 'setView') {
      pendingFocusRafRef.current = window.requestAnimationFrame(() => {
        pendingFocusRafRef.current = null;
        const currentMap = mapRef.current;
        const el = containerRef.current;
        if (!currentMap || !el || el.clientWidth < 16 || el.clientHeight < 16) return;
        try {
          currentMap.invalidateSize({ animate: false });
          currentMap.setView([focusRequest.lat, focusRequest.lng], focusRequest.zoom, {
            animate: false,
          });
          setZoomLevel(currentMap.getZoom());
          setLayoutTick((t) => t + 1);
        } catch {
          // ignore
        }
      });
    }
  }, [focusRequest]);

  // 4. Render Dynamic Clusters, Province Markers, Exact GPS Grave Pins, Migration Arcs & Sovereignty Notes
  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayLayerGroupRef.current;
    const el = containerRef.current;
    if (!map || !overlay) return;

    // Defer rendering markers if container is currently hidden (0x0) on mobile
    if (el && (el.clientWidth < 16 || el.clientHeight < 16)) {
      return;
    }

    const enableHoverTooltips = supportsHoverTooltips();

    try {
      overlay.clearLayers();

      const isSat = basemap === 'satellite';
      const showArcs = layer === 'migration' || (layer === 'all' && zoomLevel <= 7);

      // 4a. Archival Sovereignty Labels for Hoàng Sa & Trường Sa (visible at national overview)
      if (zoomLevel <= 8) {
        const islands: Array<{ name: string; sub: string; pos: [number, number] }> = [
          { name: 'QĐ. Hoàng Sa', sub: '(TP. Đà Nẵng)', pos: [16.55, 112.1] },
          { name: 'QĐ. Trường Sa', sub: '(Khánh Hòa)', pos: [10.1, 114.25] },
        ];
        for (const isl of islands) {
          const html = `
            <div style="text-align:center;pointer-events:none;white-space:nowrap;">
              <div style="width:6px;height:6px;border-radius:9999px;background:${isSat ? '#fde68a' : '#78716c'};margin:0 auto 2px;box-shadow:0 0 0 2px ${isSat ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.8)'};"></div>
              <div style="font-size:10px;font-weight:600;color:${isSat ? '#fef3c7' : '#57534e'};text-shadow:${isSat ? '0 1px 3px rgba(0,0,0,0.85)' : '0 1px 2px rgba(255,255,255,0.95)'};">${escapeHtml(isl.name)}</div>
              <div style="font-size:9px;color:${isSat ? '#e7e5e4' : '#78716c'};text-shadow:${isSat ? '0 1px 3px rgba(0,0,0,0.85)' : '0 1px 2px rgba(255,255,255,0.95)'};">${escapeHtml(isl.sub)}</div>
            </div>
          `;
          L.marker(isl.pos, {
            interactive: false,
            icon: L.divIcon({
              className: 'clan-map-sovereignty-label',
              html,
              iconSize: [110, 34],
              iconAnchor: [55, 10],
            }),
          }).addTo(overlay);
        }
      }

      // 4b. Migration Arcs from Quê tổ (Origin Unit) to Domestic Provinces
      if (showArcs) {
        const domesticArcs = migrationArcs.filter(
          (a) =>
            a.toUnit.macroRegion !== 'nuoc_ngoai' &&
            isFiniteLatLng(a.fromUnit.lat, a.fromUnit.lng) &&
            isFiniteLatLng(a.toUnit.lat, a.toUnit.lng)
        );
        const maxCount = Math.max(1, ...domesticArcs.map((a) => a.memberCount));

        for (const arc of domesticArcs) {
          const curvePts = createQuadraticArcPoints(
            [arc.fromUnit.lat, arc.fromUnit.lng],
            [arc.toUnit.lat, arc.toUnit.lng]
          );
          const weight =
            layer === 'migration'
              ? 1.8 + (arc.memberCount / maxCount) * 3.4
              : 1.2 + (arc.memberCount / maxCount) * 1.8;
          const opacity = layer === 'migration' ? 0.85 : 0.34;

          const poly = L.polyline(curvePts, {
            color: isSat ? '#fbbf24' : '#92400e',
            weight,
            opacity,
            interactive: enableHoverTooltips,
            className: layer === 'migration' ? 'clan-migration-arc-animated' : '',
          }).addTo(overlay);

          if (enableHoverTooltips) {
            const branchText =
              arc.branches.length > 0 ? `<br/>Chi phái: ${escapeHtml(arc.branches.join(', '))}` : '';
            poly.bindTooltip(
              `<strong>${escapeHtml(arc.fromUnit.shortLabel)} → ${escapeHtml(arc.toUnit.label)}</strong><br/>${arc.memberCount} thành viên · Đời ${arc.minGen}${arc.maxGen > arc.minGen ? `–${arc.maxGen}` : ''}${branchText}`,
              { sticky: true, className: 'clan-leaflet-tooltip' }
            );
          }
        }
      }

      // 4c. Ancestral Origin Marker ("Quê tổ") when in Migration mode
      if (layer === 'migration' && isFiniteLatLng(originUnit.lat, originUnit.lng)) {
        const originIcon = L.divIcon({
          className: 'clan-map-sovereignty-label',
          html: `
            <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
              <div style="width:30px;height:30px;border-radius:9999px;background:#78350f;border:2.5px solid #fef3c7;box-shadow:0 0 0 5px rgba(180,83,9,0.28),0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fffbeb;font-size:13px;font-weight:700;">★</div>
              <div style="margin-top:3px;padding:2px 7px;border-radius:6px;background:#78350f;color:#fffbeb;font-size:10.5px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">Quê tổ · ${escapeHtml(originUnit.shortLabel)}</div>
            </div>
          `,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        L.marker([originUnit.lat, originUnit.lng], {
          icon: originIcon,
          zIndexOffset: 900,
        })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            window.setTimeout(() => onSelectRegionRef.current(originUnit.key), 0);
          })
          .addTo(overlay);
      }

      // 4d. Screen-Space Greedy Clustering for Domestic Province Markers (or 2-tier Ward/Commune unpacking at zoom >= 8)
      const unpackWardMode = zoomLevel >= 8 && layer !== 'burial' && livingAreaPins.length > 0;
      const unpackedRegionKeys = new Set<string>();
      if (unpackWardMode) {
        const pinsByParent = new Map<string, LivingAreaPin[]>();
        for (const pin of livingAreaPins) {
          const list = pinsByParent.get(pin.parentRegionKey) ?? [];
          list.push(pin);
          pinsByParent.set(pin.parentRegionKey, list);
        }
        for (const [parentKey, pins] of pinsByParent.entries()) {
          if (pins.length > 1 || pins.some((p) => p.hasCustomOrWardCoords)) {
            unpackedRegionKeys.add(parentKey);
          }
        }
      }

      const activeDomestic = regions.filter((r) => {
        if (r.unit.macroRegion === 'nuoc_ngoai') return false;
        if (!isFiniteLatLng(r.unit.lat, r.unit.lng)) return false;
        if (unpackWardMode && unpackedRegionKeys.has(r.unit.key)) {
          return layer === 'all' && r.burialMembers.length > 0;
        }
        return getRegionCountForLayer(r, layer) > 0;
      });

      interface MarkerCluster {
        members: EnhancedMapRegionSummary[];
        lat: number;
        lng: number;
        totalCount: number;
        livingCount: number;
        burialCount: number;
      }

      const clusterRadiusPx = zoomLevel <= 5 ? 46 : zoomLevel === 6 ? 38 : zoomLevel === 7 ? 26 : 0;
      const clusters: MarkerCluster[] = [];

      // Sort highest count first so major hubs anchor clusters stably
      const sortedForCluster = [...activeDomestic].sort(
        (a, b) => getRegionCountForLayer(b, layer) - getRegionCountForLayer(a, layer)
      );

      for (const reg of sortedForCluster) {
        const pt = map.latLngToContainerPoint([reg.unit.lat, reg.unit.lng]);
        const regCount =
          unpackWardMode && unpackedRegionKeys.has(reg.unit.key)
            ? reg.burialMembers.length
            : getRegionCountForLayer(reg, layer);

        let matchedCluster: MarkerCluster | null = null;
        if (clusterRadiusPx > 0) {
          for (const c of clusters) {
            const cPt = map.latLngToContainerPoint([c.lat, c.lng]);
            if (Math.hypot(pt.x - cPt.x, pt.y - cPt.y) <= clusterRadiusPx) {
              matchedCluster = c;
              break;
            }
          }
        }

        if (matchedCluster) {
          const newTotal = matchedCluster.totalCount + regCount;
          matchedCluster.lat =
            (matchedCluster.lat * matchedCluster.totalCount + reg.unit.lat * regCount) / newTotal;
          matchedCluster.lng =
            (matchedCluster.lng * matchedCluster.totalCount + reg.unit.lng * regCount) / newTotal;
          matchedCluster.totalCount = newTotal;
          matchedCluster.livingCount += reg.livingMembers.length;
          matchedCluster.burialCount += reg.burialMembers.length;
          matchedCluster.members.push(reg);
        } else {
          clusters.push({
            members: [reg],
            lat: reg.unit.lat,
            lng: reg.unit.lng,
            totalCount: regCount,
            livingCount: reg.livingMembers.length,
            burialCount: reg.burialMembers.length,
          });
        }
      }

      for (const cluster of clusters) {
        if (!isFiniteLatLng(cluster.lat, cluster.lng)) continue;

        if (cluster.members.length > 1) {
          // Multi-province cluster badge — click smoothly zooms to unpack!
          const size = Math.min(46, Math.max(36, 28 + Math.sqrt(cluster.totalCount) * 2.1));
          const isBurialDominant =
            layer === 'burial' || (layer === 'all' && cluster.burialCount > cluster.livingCount);
          const bg = isBurialDominant ? '#92400e' : '#064e3b';
          const ring = isBurialDominant ? 'rgba(180,83,9,0.28)' : 'rgba(6,95,70,0.28)';
          const topNames = cluster.members
            .slice(0, 3)
            .map((m) => m.unit.shortLabel)
            .join(', ');

          const html = `
            <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:pointer;padding:4px;">
              <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#ffffff;border:2.5px solid #ffffff;box-shadow:0 0 0 5px ${ring},0 4px 12px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums;">
                ${cluster.totalCount}
              </div>
              <div style="margin-top:3px;padding:1px 6px;border-radius:5px;background:rgba(255,255,255,0.94);color:#1c1917;font-size:10px;font-weight:600;white-space:nowrap;border:1px solid rgba(28,25,23,0.12);box-shadow:0 1px 4px rgba(0,0,0,0.12);">
                ${cluster.members.length} tỉnh · Chạm tách
              </div>
            </div>
          `;

          const marker = L.marker([cluster.lat, cluster.lng], {
            icon: L.divIcon({
              className: 'clan-map-sovereignty-label',
              html,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            }),
            zIndexOffset: 500 + cluster.totalCount,
          }).addTo(overlay);

          if (enableHoverTooltips) {
            marker.bindTooltip(
              `<strong>Cụm ${cluster.members.length} tỉnh/thành</strong><br/>${escapeHtml(topNames)}${cluster.members.length > 3 ? ` và ${cluster.members.length - 3} tỉnh khác` : ''}<br/>Tổng: ${cluster.totalCount} hồ sơ · <em>Chạm để tách rõ từng tỉnh</em>`,
              { direction: 'top', offset: [0, -18], className: 'clan-leaflet-tooltip' }
            );
          }

          marker.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            const pts = cluster.members.map((m) => [m.unit.lat, m.unit.lng] as [number, number]);
            safeFlyToBounds(map, pts, { maxZoom: 9, duration: 0.55, pad: 0.45 });
          });
        } else {
          // Single Province Marker
          const reg = cluster.members[0];
          const count = cluster.totalCount;
          const isSelected = selectedRegionKey === reg.unit.key;
          const isOrigin = reg.unit.key === originUnit.key;
          const isUnpackedBurialOnly = unpackWardMode && unpackedRegionKeys.has(reg.unit.key);
          const isBurialDominant =
            isUnpackedBurialOnly ||
            layer === 'burial' ||
            (layer === 'all' && reg.burialMembers.length > reg.livingMembers.length);

          const size = Math.min(44, Math.max(32, 26 + Math.sqrt(count) * 2.1));
          const bg = isBurialDominant ? '#b45309' : '#065f46';
          const halo = isSelected
            ? `0 0 0 6px ${isBurialDominant ? 'rgba(180,83,9,0.34)' : 'rgba(6,95,70,0.34)'}, 0 6px 14px rgba(0,0,0,0.28)`
            : '0 3px 10px rgba(0,0,0,0.22)';

          const showLabel = isSelected || count >= 3 || zoomLevel >= 6;
          const labelText = isUnpackedBurialOnly
            ? `Mộ · ${reg.unit.shortLabel}`
            : `${reg.unit.shortLabel}${isOrigin && layer !== 'migration' ? ' ★' : ''}`;
          const labelHtml = showLabel
            ? `<div style="margin-top:2px;padding:1.5px 6px;border-radius:5px;background:${isSelected ? '#1c1917' : 'rgba(255,255,255,0.94)'};color:${isSelected ? '#faf8f4' : '#1c1917'};font-size:10.5px;font-weight:${isSelected ? '700' : '600'};white-space:nowrap;border:1px solid ${isSelected ? '#1c1917' : 'rgba(28,25,23,0.12)'};box-shadow:0 1px 4px rgba(0,0,0,0.12);">${escapeHtml(labelText)}</div>`
            : '';

          const html = `
            <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:pointer;padding:4px;">
              <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#ffffff;border:${isSelected ? '3px' : '2px'} solid #ffffff;box-shadow:${halo};display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;">
                ${count}
              </div>
              ${labelHtml}
            </div>
          `;

          const marker = L.marker([reg.unit.lat, reg.unit.lng], {
            icon: L.divIcon({
              className: 'clan-map-sovereignty-label',
              html,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            }),
            zIndexOffset: isSelected ? 800 : 300 + count,
          }).addTo(overlay);

          if (enableHoverTooltips) {
            const legacyHint =
              reg.legacySubLabels.length > 0
                ? `<br/><span style="color:#d6d3d1;">Địa danh gốc: ${escapeHtml(reg.legacySubLabels.join(', '))}</span>`
                : '';

            marker.bindTooltip(
              `<strong>${escapeHtml(reg.unit.label)}</strong><br/>${reg.livingMembers.length} con cháu · ${reg.burialMembers.length} mộ phần${reg.pinnedBurialCount > 0 ? ` (${reg.pinnedBurialCount} có GPS)` : ''}${legacyHint}`,
              { direction: 'top', offset: [0, -16], className: 'clan-leaflet-tooltip' }
            );
          }

          marker.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            window.setTimeout(() => onSelectRegionRef.current(reg.unit.key), 0);
          });
        }
      }

      // 4d-bis. Zoomed-In 2-Tier Ward / Commune Living Pins (zoom >= 8)
      if (unpackWardMode) {
        for (const pin of livingAreaPins) {
          if (!unpackedRegionKeys.has(pin.parentRegionKey)) continue;
          if (!isFiniteLatLng(pin.lat, pin.lng)) continue;
          const count = pin.members.length;
          const isSelectedParent = selectedRegionKey === pin.parentRegionKey;
          const size = Math.min(40, Math.max(30, 24 + Math.sqrt(count) * 2.1));
          const shortWard = pin.label.split(',')[0]?.trim() || pin.label;

          const html = `
            <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:pointer;padding:4px;">
              <div style="width:${size}px;height:${size}px;border-radius:9999px;background:#047857;color:#ffffff;border:2.5px solid #ffffff;box-shadow:${isSelectedParent ? '0 0 0 5px rgba(4,120,87,0.28),' : ''}0 3px 10px rgba(0,0,0,0.24);display:flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;">
                ${count}
              </div>
              <div style="margin-top:2px;padding:1.5px 6px;border-radius:5px;background:rgba(255,255,255,0.95);color:#064e3b;font-size:10.5px;font-weight:700;white-space:nowrap;border:1px solid rgba(4,120,87,0.28);box-shadow:0 1px 4px rgba(0,0,0,0.14);">
                ${escapeHtml(shortWard)}
              </div>
            </div>
          `;

          const wMarker = L.marker([pin.lat, pin.lng], {
            icon: L.divIcon({
              className: 'clan-map-sovereignty-label',
              html,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            }),
            zIndexOffset: 650 + count,
          }).addTo(overlay);

          if (enableHoverTooltips) {
            const sampleNames = pin.members
              .slice(0, 4)
              .map((m) => escapeHtml(m.fullName))
              .join(', ');
            wMarker.bindTooltip(
              `<strong>${escapeHtml(pin.label)}</strong><br/>${count} con cháu đang sinh sống<br/><span style="color:#d6d3d1;">${sampleNames}${count > 4 ? ` (+${count - 4} người)` : ''}</span>`,
              { direction: 'top', offset: [0, -16], className: 'clan-leaflet-tooltip' }
            );
          }

          wMarker.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            window.setTimeout(() => {
              if (onSelectLivingAreaRef.current) {
                onSelectLivingAreaRef.current(pin);
              } else {
                onSelectRegionRef.current(pin.parentRegionKey);
              }
            }, 0);
          });
        }
      }

      // 4e. Exact GPS Grave Pins (shown in Burial mode OR when zoomed into local area >= 7)
      const shouldShowExactGraves =
        exactGravePins.length > 0 && (layer === 'burial' || zoomLevel >= 7);

      if (shouldShowExactGraves) {
        for (const pin of exactGravePins) {
          if (
            pin.geo.lat === null ||
            pin.geo.lng === null ||
            !isFiniteLatLng(pin.geo.lat, pin.geo.lng)
          ) {
            continue;
          }
          const graveHtml = `
            <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-95%);cursor:pointer;padding:2px;">
              <div style="padding:3px 7px;border-radius:8px;background:#78350f;color:#fffbeb;border:1.5px solid #fef3c7;box-shadow:0 3px 10px rgba(0,0,0,0.32);font-size:10.5px;font-weight:600;white-space:nowrap;display:flex;align-items:center;gap:4px;">
                <span>✦</span>
                <span>${escapeHtml(pin.member.fullName)}</span>
              </div>
              <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #78350f;"></div>
            </div>
          `;
          const gMarker = L.marker([pin.geo.lat, pin.geo.lng], {
            icon: L.divIcon({
              className: 'clan-map-sovereignty-label',
              html: graveHtml,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            }),
            zIndexOffset: 950,
          }).addTo(overlay);

          if (enableHoverTooltips) {
            gMarker.bindTooltip(
              `<strong>Mộ phần: ${escapeHtml(pin.member.fullName)}</strong><br/>${escapeHtml(pin.geo.placeName)}${pin.lunarLabel ? `<br/>Ngày giỗ: ${escapeHtml(pin.lunarLabel)}` : ''}<br/><em>Chạm để mở chi tiết & chỉ đường</em>`,
              { direction: 'top', offset: [0, -28], className: 'clan-leaflet-tooltip' }
            );
          }

          gMarker.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            window.setTimeout(() => onSelectGraveRef.current(pin.member), 0);
          });
        }
      }
    } catch (err) {
      console.error('ClanLeafletMap overlay render error:', err);
    }
  }, [regions, livingAreaPins, exactGravePins, originUnit, migrationArcs, layer, selectedRegionKey, zoomLevel, basemap, layoutTick]);

  const handleZoomIn = () => {
    try {
      mapRef.current?.zoomIn();
    } catch {
      // ignore
    }
  };
  const handleZoomOut = () => {
    try {
      mapRef.current?.zoomOut();
    } catch {
      // ignore
    }
  };
  const handleResetVietnam = () => {
    safeFlyTo(mapRef.current, VIETNAM_DEFAULT_CENTER[0], VIETNAM_DEFAULT_CENTER[1], VIETNAM_DEFAULT_ZOOM, {
      duration: 0.55,
    });
  };
  const handleFocusOrigin = () => {
    safeFlyTo(mapRef.current, originUnit.lat, originUnit.lng, 8, { duration: 0.6 });
    onSelectRegion(originUnit.key);
  };

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-[#DCD6CA] bg-[#E8EDF0]">
      <div
        ref={containerRef}
        className={`clan-leaflet-container w-full ${heightClassName}`}
        role="region"
        aria-label="Bản đồ địa lý tương tác phân bố con cháu và mộ phần"
      />

      {/* Top-Left Floating Basemap Switcher — Compact on mobile so it NEVER overlaps zoom stack */}
      <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-[25] flex items-center gap-0.5 sm:gap-1 p-1 rounded-xl bg-white/95 backdrop-blur-md border border-[#DCD6CA] shadow-sm">
        {(
          [
            { id: 'administrative', label: 'Hành chính', icon: Layers },
            { id: 'satellite', label: 'Vệ tinh', icon: Satellite },
            { id: 'heritage', label: 'Tối giản', icon: Compass },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = basemap === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onBasemapChange(item.id)}
              title={`Chế độ bản đồ ${item.label}`}
              aria-label={`Chế độ bản đồ ${item.label}`}
              aria-pressed={active}
              className={`min-h-[34px] min-w-[34px] sm:min-w-0 px-2 sm:px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'bg-emerald-900 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-[#FAF8F4] hover:text-stone-950'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className={active ? 'inline' : 'hidden sm:inline'}>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Top-Right Floating Zoom & Navigation Controls */}
      <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-[25] flex flex-col gap-1.5">
        <div className="flex flex-col rounded-xl bg-white/95 backdrop-blur-md border border-[#DCD6CA] shadow-sm overflow-hidden divide-y divide-[#EFECE4]">
          <button
            type="button"
            onClick={handleZoomIn}
            title="Phóng to bản đồ"
            aria-label="Phóng to bản đồ"
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-stone-700 hover:bg-[#FAF8F4] hover:text-emerald-950 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            title="Thu nhỏ bản đồ"
            aria-label="Thu nhỏ bản đồ"
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-stone-700 hover:bg-[#FAF8F4] hover:text-emerald-950 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleResetVietnam}
          title="Thu gọn toàn quốc Việt Nam"
          aria-label="Thu gọn toàn quốc Việt Nam"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/95 backdrop-blur-md border border-[#DCD6CA] shadow-sm flex items-center justify-center text-stone-700 hover:bg-[#FAF8F4] hover:text-emerald-950 cursor-pointer"
        >
          <LocateFixed className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleFocusOrigin}
          title={`Về Quê tổ (${originUnit.shortLabel})`}
          aria-label={`Về Quê tổ (${originUnit.shortLabel})`}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-900 text-amber-50 border border-amber-800 shadow-sm flex items-center justify-center hover:bg-amber-800 cursor-pointer"
        >
          <Route className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom-Left Compact Legend Strip (Responsive on BOTH mobile and desktop) */}
      <div className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 z-[25] flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/94 backdrop-blur-md border border-[#DCD6CA] text-[11px] text-stone-700 shadow-xs max-w-[calc(100%-8.5rem)] sm:max-w-none">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-800 inline-block shrink-0" />
          Con cháu
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-700 inline-block shrink-0" />
          Mộ phần
        </span>
        {exactGravePins.length > 0 && (
          <span className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap text-amber-900 font-medium">
            <span>✦</span>
            <span>{exactGravePins.length} mộ có GPS</span>
          </span>
        )}
        <span className="hidden md:inline text-stone-400">·</span>
        <span className="hidden md:inline text-stone-500 whitespace-nowrap">
          {zoomLevel >= 8
            ? 'Đang tách rõ từng Phường/Xã'
            : 'Phóng to để tách tỉnh & Phường/Xã'}
        </span>
      </div>
    </div>
  );
};
