import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Moon, Navigation, Search, Sun } from 'lucide-react';
import { Property } from '../types';

interface Props {
  center: { lat: number; lng: number };
  radiusKm: number | null;
  properties: Property[];
  hoveredIndex: number | null;
  selectedIndex: number | null;
  onSelectProperty: (index: number) => void;
  onOpenDetail: (property: Property) => void;
  onMapPickLocation: (lat: number, lng: number) => void;
  onRadiusChange: (km: number | null) => void;
  onSearchThisArea: () => void;
  areaDirty: boolean;
  isSearching: boolean;
}

const formatCompactPrice = (rent: string, rentValue?: number | null): string => {
  const symMatch = (rent || '').match(/[₹$£€]/);
  const sym = symMatch ? symMatch[0] : '₹';
  if (rentValue && rentValue > 0) {
    if (rentValue >= 100000) return `${sym}${(rentValue / 100000).toFixed(1)}L`;
    if (rentValue >= 1000) return `${sym}${Math.round(rentValue / 1000)}k`;
    return `${sym}${rentValue}`;
  }
  return (rent || 'Rent').replace('/mo', '').slice(0, 8);
};

const escapeHtml = (val: string): string =>
  val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const PropertyMap: React.FC<Props> = ({
  center,
  radiusKm,
  properties,
  hoveredIndex,
  selectedIndex,
  onSelectProperty,
  onOpenDetail,
  onMapPickLocation,
  onRadiusChange,
  onSearchThisArea,
  areaDirty,
  isSearching,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const centerLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<number, { marker: L.Marker; prop: Property }>>(new Map());
  const onPickRef = useRef(onMapPickLocation);
  const onSelectRef = useRef(onSelectProperty);
  const onDetailRef = useRef(onOpenDetail);
  const [darkTiles, setDarkTiles] = useState(true);

  const buildMarkerIcon = (prop: Property, isActive: boolean) => {
    const pill = formatCompactPrice(prop.rent, prop.rent_value);
    const isOwner = prop.listed_by === 'By Owner';
    const bg = isActive ? '#9333ea' : isOwner ? '#059669' : '#1e293b';
    const border = isActive ? '#f0abfc' : isOwner ? '#34d399' : '#60a5fa';
    const scale = isActive ? 'transform:scale(1.15);' : '';
    return L.divIcon({
      className: 'price-pill-marker',
      html: `<div style="display:inline-flex;align-items:center;justify-content:center;padding:3px 9px;border-radius:9999px;background:${bg};color:#ffffff;font-weight:700;font-size:11px;border:1.5px solid ${border};box-shadow:0 4px 12px rgba(0,0,0,0.55);white-space:nowrap;transition:transform 0.15s ease;${scale}">${escapeHtml(pill)}</div>`,
      iconSize: [56, 24],
      iconAnchor: [28, 12],
    });
  };

  onPickRef.current = onMapPickLocation;
  onSelectRef.current = onSelectProperty;
  onDetailRef.current = onOpenDetail;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const centerLayer = L.layerGroup().addTo(map);
    const markersLayer = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onPickRef.current(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    });

    mapRef.current = map;
    centerLayerRef.current = centerLayer;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      centerLayerRef.current = null;
      markersLayerRef.current = null;
      markerMapRef.current.clear();
    };
  }, []);

  // Update center pin and radius circle
  useEffect(() => {
    const map = mapRef.current;
    const layer = centerLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const pinIcon = L.divIcon({
      className: 'price-pill-marker',
      html: `<div style="width:20px;height:20px;border-radius:9999px;background:#3b82f6;border:3px solid #ffffff;box-shadow:0 0 0 6px rgba(59,130,246,0.28),0 4px 12px rgba(0,0,0,0.6);"></div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });

    const centerMarker = L.marker([center.lat, center.lng], {
      icon: pinIcon,
      draggable: true,
      zIndexOffset: 500,
    }).addTo(layer);

    centerMarker.bindTooltip('Search Center (drag or click map to move)', { direction: 'top', offset: [0, -10] });
    centerMarker.on('dragend', () => {
      const pos = centerMarker.getLatLng();
      onPickRef.current(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
    });

    let circle: L.Circle | null = null;
    if (radiusKm && radiusKm > 0) {
      circle = L.circle([center.lat, center.lng], {
        radius: radiusKm * 1000,
        color: '#60a5fa',
        weight: 2,
        dashArray: '6 6',
        fillColor: '#3b82f6',
        fillOpacity: 0.09,
      }).addTo(layer);
    }

    if (circle) {
      map.fitBounds(circle.getBounds(), { padding: [28, 28], maxZoom: 14 });
    } else {
      map.setView([center.lat, center.lng], Math.max(map.getZoom(), 11), { animate: true });
    }
  }, [center.lat, center.lng, radiusKm]);

  // Render property markers when properties list changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    map.closePopup();
    layer.clearLayers();
    markerMapRef.current.clear();

    const boundsPoints: L.LatLngExpression[] = [[center.lat, center.lng]];

    properties.forEach((prop, idx) => {
      if (typeof prop.lat !== 'number' || typeof prop.lng !== 'number') return;
      boundsPoints.push([prop.lat, prop.lng]);

      const isOwner = prop.listed_by === 'By Owner';
      const marker = L.marker([prop.lat, prop.lng], {
        icon: buildMarkerIcon(prop, false),
        zIndexOffset: isOwner ? 200 : 100,
      }).addTo(layer);

      const distLabel =
        typeof prop.distance_km === 'number' ? `<span style="color:#60a5fa;">• ${prop.distance_km} km away</span>` : '';
      const precisionTag =
        prop.coord_precision === 'neighborhood'
          ? '<span style="font-size:10px;color:#94a3b8;">(Approx. area)</span>'
          : '';

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '210px';
      popupEl.innerHTML = `
        <div style="font-size:15px;font-weight:800;color:#fff;margin-bottom:2px;">${escapeHtml(prop.rent)}</div>
        <div style="font-size:12px;font-weight:600;color:#cbd5e1;margin-bottom:4px;line-height:1.3;">${escapeHtml(prop.name)}</div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">
          ${escapeHtml(prop.location)} ${distLabel} ${precisionTag}
        </div>
        <div style="display:flex;gap:6px;font-size:11px;color:#cbd5e1;margin-bottom:8px;">
          <span style="background:rgba(255,255,255,0.08);padding:2px 7px;border-radius:6px;">${escapeHtml(prop.beds || 'N/A')} BHK</span>
          <span style="background:rgba(255,255,255,0.08);padding:2px 7px;border-radius:6px;">${escapeHtml(prop.area_sqft || 'N/A')}</span>
        </div>
      `;

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.gap = '6px';

      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.textContent = 'View Details';
      detailBtn.style.cssText =
        'flex:1;padding:5px 8px;border-radius:8px;background:linear-gradient(135deg,#1e40af,#7e22ce);color:#fff;font-size:11px;font-weight:700;border:none;cursor:pointer;';
      detailBtn.onclick = () => onDetailRef.current(prop);
      btnRow.appendChild(detailBtn);

      if (prop.link) {
        const extLink = document.createElement('a');
        extLink.href = prop.link;
        extLink.target = '_blank';
        extLink.rel = 'noreferrer';
        extLink.textContent = 'Open';
        extLink.style.cssText =
          'padding:5px 9px;border-radius:8px;background:rgba(255,255,255,0.1);color:#e2e8f0;font-size:11px;font-weight:600;text-decoration:none;';
        btnRow.appendChild(extLink);
      }

      popupEl.appendChild(btnRow);
      marker.bindPopup(popupEl);

      marker.on('click', () => {
        onSelectRef.current(idx);
      });

      markerMapRef.current.set(idx, { marker, prop });
    });

    if (boundsPoints.length > 1 && !radiusKm) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 14 });
    }
  }, [properties, center.lat, center.lng, radiusKm]);

  // Update marker highlight styles without recreating markers/popups
  useEffect(() => {
    markerMapRef.current.forEach(({ marker, prop }, idx) => {
      const isActive = idx === hoveredIndex || idx === selectedIndex;
      const isOwner = prop.listed_by === 'By Owner';
      marker.setIcon(buildMarkerIcon(prop, isActive));
      marker.setZIndexOffset(isActive ? 900 : isOwner ? 200 : 100);
    });
  }, [hoveredIndex, selectedIndex]);

  // Open popup when selectedIndex changes
  useEffect(() => {
    if (selectedIndex === null) return;
    const entry = markerMapRef.current.get(selectedIndex);
    if (entry && !entry.marker.isPopupOpen()) {
      entry.marker.openPopup();
    }
  }, [selectedIndex]);

  const radiusChoices: Array<{ label: string; value: number | null }> = [
    { label: '2 km', value: 2 },
    { label: '5 km', value: 5 },
    { label: '10 km', value: 10 },
    { label: '25 km', value: 25 },
    { label: 'All', value: null },
  ];

  return (
    <div className="relative w-full h-full min-h-[380px] rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
      <div
        ref={containerRef}
        className={`w-full h-full min-h-[380px] z-0 ${darkTiles ? 'leaflet-dark-tiles' : ''}`}
      />

      {/* Top overlay: Interactive instructions + Radius quick-switch + Map Theme */}
      <div className="absolute top-3 left-12 right-2.5 sm:left-14 sm:right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="hidden sm:flex pointer-events-auto px-3 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-white/15 text-[11px] text-slate-200 items-center gap-2 shadow-lg">
          <Crosshair className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span>Click or drag pin to pick area</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => setDarkTiles((d) => !d)}
            title={darkTiles ? 'Switch to Light Map' : 'Switch to Dark Map'}
            className="p-1.5 sm:p-2 rounded-xl bg-slate-950/85 backdrop-blur-md border border-white/15 text-slate-200 hover:bg-slate-900 shadow-lg"
          >
            {darkTiles ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-blue-300" />}
          </button>

          <div className="flex items-center gap-0.5 sm:gap-1 p-1 rounded-xl bg-slate-950/85 backdrop-blur-md border border-white/15 shadow-lg">
            <Navigation className="hidden sm:block w-3.5 h-3.5 text-blue-400 ml-1.5 mr-0.5" />
            {radiusChoices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                onClick={() => onRadiusChange(choice.value)}
                className={`px-1.5 sm:px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  radiusKm === choice.value
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom overlay: Search This Area button when pin moved + Legend */}
      <div className="absolute bottom-4 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto px-3 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-white/10 text-[10px] text-slate-300 flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> By Owner
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block" /> Agent / Other
          </span>
        </div>

        {areaDirty && (
          <button
            type="button"
            disabled={isSearching}
            onClick={onSearchThisArea}
            className="pointer-events-auto px-4 py-2 rounded-xl premium-gradient text-white text-xs font-bold shadow-xl flex items-center gap-2 hover:opacity-95 active:scale-95 transition-all disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" />
            {isSearching ? 'Searching Area...' : 'Search This Area'}
          </button>
        )}
      </div>
    </div>
  );
};
