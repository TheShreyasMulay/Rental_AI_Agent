import React, { useEffect, useRef, useState } from 'react';
import {
  GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapMouseEvent,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(maplibreWorkerUrl);

interface GeoJsonFC {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: Record<string, any>;
    geometry: {
      type: 'Polygon' | 'Point';
      coordinates: any;
    };
  }>;
}
import {
  Box,
  Crosshair,
  Layers,
  LocateFixed,
  Moon,
  Navigation,
  Search,
  Sun,
} from 'lucide-react';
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
  appTheme?: 'dark' | 'light';
}

type MapThemeMode = 'night' | 'day' | '2d';

const STYLE_URLS: Record<MapThemeMode, string> = {
  night: 'https://tiles.openfreemap.org/styles/positron',
  day: 'https://tiles.openfreemap.org/styles/liberty',
  '2d': 'https://tiles.openfreemap.org/styles/positron',
};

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

const buildCircleGeoJson = (
  lat: number,
  lng: number,
  radiusKm: number,
  steps = 64
): GeoJsonFC => {
  const coords: [number, number][] = [];
  const earthRadiusKm = 6371;
  const latRad = (lat * Math.PI) / 180;
  const d = radiusKm / earthRadiusKm;

  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    const pLat = Math.asin(
      Math.sin(latRad) * Math.cos(d) + Math.cos(latRad) * Math.sin(d) * Math.cos(theta)
    );
    const pLng =
      (lng * Math.PI) / 180 +
      Math.atan2(
        Math.sin(theta) * Math.sin(d) * Math.cos(latRad),
        Math.cos(d) - Math.sin(latRad) * Math.sin(pLat)
      );
    coords.push([(pLng * 180) / Math.PI, (pLat * 180) / Math.PI]);
  }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [coords] },
      },
    ],
  };
};

const buildPropertiesGeoJson = (properties: Property[]): GeoJsonFC => ({
  type: 'FeatureCollection',
  features: properties
    .map((prop, idx) => ({ prop, idx }))
    .filter(({ prop }) => typeof prop.lat === 'number' && typeof prop.lng === 'number')
    .map(({ prop, idx }) => ({
      type: 'Feature' as const,
      properties: {
        idx,
        isOwner: prop.listed_by === 'By Owner' ? 1 : 0,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: [prop.lng as number, prop.lat as number],
      },
    })),
});

const applyNightAtlasTheme = (map: MapLibreMap) => {
  const style = map.getStyle();
  if (!style?.layers) return;

  for (const layer of style.layers) {
    try {
      if (layer.type === 'background') {
        map.setPaintProperty(layer.id, 'background-color', '#060d1d');
      } else if (layer.type === 'fill') {
        const lid = layer.id.toLowerCase();
        if (lid.includes('water')) {
          map.setPaintProperty(layer.id, 'fill-color', '#0a1c3a');
        } else if (lid.includes('park') || lid.includes('green') || lid.includes('wood') || lid.includes('grass')) {
          map.setPaintProperty(layer.id, 'fill-color', '#0b2223');
        } else if (lid.includes('building')) {
          map.setPaintProperty(layer.id, 'fill-color', '#132038');
          map.setPaintProperty(layer.id, 'fill-outline-color', '#1e3a5f');
        } else {
          map.setPaintProperty(layer.id, 'fill-color', '#0b1426');
        }
      } else if (layer.type === 'line') {
        const lid = layer.id.toLowerCase();
        if (lid.includes('water')) {
          map.setPaintProperty(layer.id, 'line-color', '#112c59');
        } else if (lid.includes('motorway') || lid.includes('trunk') || lid.includes('primary')) {
          map.setPaintProperty(layer.id, 'line-color', '#2b4470');
        } else if (lid.includes('boundary')) {
          map.setPaintProperty(layer.id, 'line-color', '#334155');
        } else {
          map.setPaintProperty(layer.id, 'line-color', '#16243d');
        }
      } else if (layer.type === 'symbol') {
        map.setPaintProperty(layer.id, 'text-color', '#cbd5e1');
        map.setPaintProperty(layer.id, 'text-halo-color', '#060d1d');
      }
    } catch {
      // Ignore expression-protected properties
    }
  }
};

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
  appTheme = 'dark',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const centerMarkerRef = useRef<Marker | null>(null);
  const markerMapRef = useRef<
    Map<number, { marker: Marker; el: HTMLDivElement; prop: Property }>
  >(new Map());
  const activePopupRef = useRef<Popup | null>(null);
  const [mapTheme, setMapTheme] = useState<MapThemeMode>(appTheme === 'light' ? 'day' : 'night');
  const [is3D, setIs3D] = useState(true);
  const [layersOpen, setLayersOpen] = useState(false);

  const onPickRef = useRef(onMapPickLocation);
  const onSelectRef = useRef(onSelectProperty);
  const onDetailRef = useRef(onOpenDetail);
  const centerRef = useRef(center);
  const radiusRef = useRef(radiusKm);
  const propsRef = useRef(properties);
  const themeRef = useRef(mapTheme);
  const prevThemeRef = useRef<MapThemeMode>(mapTheme);
  const is3DRef = useRef(is3D);

  onPickRef.current = onMapPickLocation;
  onSelectRef.current = onSelectProperty;
  onDetailRef.current = onOpenDetail;
  centerRef.current = center;
  radiusRef.current = radiusKm;
  propsRef.current = properties;
  themeRef.current = mapTheme;
  is3DRef.current = is3D;

  const styleMarkerElement = (el: HTMLDivElement, prop: Property, isActive: boolean) => {
    const isOwner = prop.listed_by === 'By Owner';
    const bg = isActive ? '#9333ea' : isOwner ? '#059669' : '#0f172a';
    const border = isActive ? '#f0abfc' : isOwner ? '#34d399' : '#38bdf8';
    el.style.background = bg;
    el.style.border = `1.5px solid ${border}`;
    el.style.transform = isActive ? 'scale(1.16)' : 'scale(1)';
    el.style.zIndex = isActive ? '50' : isOwner ? '20' : '10';
  };

  const syncCustomOverlays = (map: MapLibreMap, skipLoadedCheck = false) => {
    if (!skipLoadedCheck && !map.isStyleLoaded()) return;
    if (!map.getStyle()) return;

    if (themeRef.current === 'night') {
      applyNightAtlasTheme(map);
    }

    // Add 3D building extrusions layer from OpenFreeMap openmaptiles
    const style = map.getStyle();
    const hasOpenMapTiles = Boolean(style?.sources?.openmaptiles);
    if (hasOpenMapTiles && !map.getLayer('rental-3d-buildings')) {
      const labelLayerId = style?.layers?.find(
        (l: any) => l.type === 'symbol' && l.layout?.['text-field']
      )?.id;
      map.addLayer(
        {
          id: 'rental-3d-buildings',
          source: 'openmaptiles',
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 13.5,
          layout: {
            visibility: is3DRef.current && themeRef.current !== '2d' ? 'visible' : 'none',
          },
          paint: {
            'fill-extrusion-color': themeRef.current === 'night' ? '#1b2e4f' : '#cbd5e1',
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 14],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.72,
          },
        },
        labelLayerId
      );
    } else if (map.getLayer('rental-3d-buildings')) {
      map.setLayoutProperty(
        'rental-3d-buildings',
        'visibility',
        is3DRef.current && themeRef.current !== '2d' ? 'visible' : 'none'
      );
      map.setPaintProperty(
        'rental-3d-buildings',
        'fill-extrusion-color',
        themeRef.current === 'night' ? '#1b2e4f' : '#cbd5e1'
      );
    }

    // Radius circle source & layers
    const circleData: GeoJsonFC =
      radiusRef.current && radiusRef.current > 0
        ? buildCircleGeoJson(centerRef.current.lat, centerRef.current.lng, radiusRef.current)
        : { type: 'FeatureCollection', features: [] };

    if (!map.getSource('rental-radius-circle')) {
      map.addSource('rental-radius-circle', { type: 'geojson', data: circleData as any });
      map.addLayer({
        id: 'rental-radius-fill',
        type: 'fill',
        source: 'rental-radius-circle',
        paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.1 },
      });
      map.addLayer({
        id: 'rental-radius-line',
        type: 'line',
        source: 'rental-radius-circle',
        paint: {
          'line-color': '#60a5fa',
          'line-width': 2,
          'line-dasharray': [3, 2],
        },
      });
    } else {
      (map.getSource('rental-radius-circle') as GeoJSONSource).setData(circleData as any);
    }

    // Clustered GeoJSON source for zoomed-out city overview
    const propsGeo = buildPropertiesGeoJson(propsRef.current);
    if (!map.getSource('rental-clusters')) {
      map.addSource('rental-clusters', {
        type: 'geojson',
        data: propsGeo as any,
        cluster: true,
        clusterMaxZoom: 11.5,
        clusterRadius: 44,
      });

      map.addLayer({
        id: 'rental-cluster-circles',
        type: 'circle',
        source: 'rental-clusters',
        filter: ['has', 'point_count'],
        maxzoom: 12.2,
        paint: {
          'circle-color': ['step', ['get', 'point_count'], '#2563eb', 8, '#7c3aed', 20, '#059669'],
          'circle-radius': ['step', ['get', 'point_count'], 18, 8, 22, 20, 26],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.92,
        },
      });

      map.addLayer({
        id: 'rental-cluster-count',
        type: 'symbol',
        source: 'rental-clusters',
        filter: ['has', 'point_count'],
        maxzoom: 12.2,
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
        },
        paint: { 'text-color': '#ffffff' },
      });

      map.on('click', 'rental-cluster-circles', (e: MapLayerMouseEvent) => {
        const features = map.queryRenderedFeatures(e.point, { layers: ['rental-cluster-circles'] });
        const clusterId = features[0]?.properties?.cluster_id;
        const src = map.getSource('rental-clusters') as GeoJSONSource;
        if (clusterId === undefined || !src) return;
        src.getClusterExpansionZoom(clusterId).then((zoom: number) => {
          const coords = (features[0].geometry as any).coordinates as [number, number];
          map.easeTo({ center: coords, zoom: zoom + 0.8 });
        });
      });

      map.on('mouseenter', 'rental-cluster-circles', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'rental-cluster-circles', () => {
        map.getCanvas().style.cursor = '';
      });
    } else {
      (map.getSource('rental-clusters') as GeoJSONSource).setData(propsGeo as any);
    }

    syncMarkersVisibility(map);
  };

  const syncMarkersVisibility = (map: MapLibreMap) => {
    const zoom = map.getZoom();
    const showClusterOnly = zoom < 11.6 && propsRef.current.length > 15;
    markerMapRef.current.forEach(({ el }) => {
      el.style.display = showClusterOnly ? 'none' : 'inline-flex';
    });
  };

  // Initialize MapLibre map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: STYLE_URLS[themeRef.current],
      center: [center.lng, center.lat],
      zoom: 12.2,
      pitch: is3DRef.current ? 46 : 0,
      bearing: is3DRef.current ? -14 : 0,
      attributionControl: { compact: true },
    });

    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-left');

    map.on('style.load', () => {
      syncCustomOverlays(map, true);
    });

    map.on('zoomend', () => {
      syncMarkersVisibility(map);
    });

    map.on('click', (e: MapMouseEvent) => {
      // Ignore clicks on cluster bubbles or DOM markers
      if (map.getLayer('rental-cluster-circles')) {
        const hits = map.queryRenderedFeatures(e.point, { layers: ['rental-cluster-circles'] });
        if (hits.length > 0) return;
      }
      const targetEl = e.originalEvent?.target as HTMLElement | null;
      if (targetEl?.closest('.price-pill-marker')) return;
      onPickRef.current(Number(e.lngLat.lat.toFixed(5)), Number(e.lngLat.lng.toFixed(5)));
    });

    // Center draggable pin
    const centerEl = document.createElement('div');
    centerEl.style.cssText =
      'width:20px;height:20px;border-radius:9999px;background:#3b82f6;border:3px solid #ffffff;box-shadow:0 0 0 6px rgba(59,130,246,0.3),0 4px 12px rgba(0,0,0,0.65);cursor:grab;';
    const cMarker = new Marker({ element: centerEl, draggable: true })
      .setLngLat([center.lng, center.lat])
      .addTo(map);

    cMarker.on('dragend', () => {
      const pos = cMarker.getLngLat();
      onPickRef.current(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
    });

    mapRef.current = map;
    centerMarkerRef.current = cMarker;

    return () => {
      activePopupRef.current?.remove();
      markerMapRef.current.forEach(({ marker }) => marker.remove());
      markerMapRef.current.clear();
      cMarker.remove();
      map.remove();
      mapRef.current = null;
      centerMarkerRef.current = null;
    };
  }, []);

  // Sync app-level Day/Dark theme with MapLibre atlas palette
  useEffect(() => {
    setMapTheme((prev) => (prev === '2d' ? '2d' : appTheme === 'light' ? 'day' : 'night'));
  }, [appTheme]);

  // Theme change (Night Atlas / Day Atlas / Basic 2D)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (prevThemeRef.current === mapTheme) return;
    prevThemeRef.current = mapTheme;
    map.setStyle(STYLE_URLS[mapTheme]);
    if (mapTheme === '2d' && is3D) {
      setIs3D(false);
    }
  }, [mapTheme]);

  // 2D / 3D pitch toggle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      pitch: is3D && mapTheme !== '2d' ? 48 : 0,
      bearing: is3D && mapTheme !== '2d' ? -15 : 0,
      duration: 500,
    });
    if (map.getStyle() && map.getLayer('rental-3d-buildings')) {
      map.setLayoutProperty(
        'rental-3d-buildings',
        'visibility',
        is3D && mapTheme !== '2d' ? 'visible' : 'none'
      );
    }
  }, [is3D, mapTheme]);

  // Update center marker, radius circle, and camera bounds
  useEffect(() => {
    const map = mapRef.current;
    const cMarker = centerMarkerRef.current;
    if (!map || !cMarker) return;

    cMarker.setLngLat([center.lng, center.lat]);

    if (map.getStyle() && map.getSource('rental-radius-circle')) {
      const circleData: GeoJsonFC =
        radiusKm && radiusKm > 0
          ? buildCircleGeoJson(center.lat, center.lng, radiusKm)
          : { type: 'FeatureCollection', features: [] };
      (map.getSource('rental-radius-circle') as GeoJSONSource).setData(circleData as any);
    }

    if (radiusKm && radiusKm > 0) {
      const circleGeo = buildCircleGeoJson(center.lat, center.lng, radiusKm);
      const ring = circleGeo.features[0].geometry.coordinates[0] as [number, number][];
      const bounds = ring.reduce(
        (b: LngLatBounds, coord: [number, number]) => b.extend(coord),
        new LngLatBounds(ring[0], ring[0])
      );
      map.fitBounds(bounds, { padding: 36, maxZoom: 14.5, duration: 600 });
    } else {
      map.easeTo({ center: [center.lng, center.lat], zoom: 11.8, duration: 500 });
    }
  }, [center.lat, center.lng, radiusKm]);

  // Rebuild DOM price-pill markers & update cluster GeoJSON when properties change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    activePopupRef.current?.remove();
    activePopupRef.current = null;
    markerMapRef.current.forEach(({ marker }) => marker.remove());
    markerMapRef.current.clear();

    if (map.getStyle() && map.getSource('rental-clusters')) {
      (map.getSource('rental-clusters') as GeoJSONSource).setData(
        buildPropertiesGeoJson(properties) as any
      );
    }

    const bounds = new LngLatBounds([center.lng, center.lat], [center.lng, center.lat]);
    let hasPropertyPoints = false;

    properties.forEach((prop, idx) => {
      if (typeof prop.lat !== 'number' || typeof prop.lng !== 'number') return;
      hasPropertyPoints = true;
      bounds.extend([prop.lng, prop.lat]);

      const el = document.createElement('div');
      el.className = 'price-pill-marker';
      el.style.cssText =
        'display:inline-flex;align-items:center;justify-content:center;padding:3px 9px;border-radius:9999px;color:#ffffff;font-weight:700;font-size:11px;box-shadow:0 4px 12px rgba(0,0,0,0.6);white-space:nowrap;cursor:pointer;transition:transform 0.15s ease;';
      el.textContent = formatCompactPrice(prop.rent, prop.rent_value);
      styleMarkerElement(el, prop, false);

      const marker = new Marker({ element: el })
        .setLngLat([prop.lng, prop.lat])
        .addTo(map);

      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectRef.current(idx);
      });

      markerMapRef.current.set(idx, { marker, el, prop });
    });

    syncMarkersVisibility(map);

    if (hasPropertyPoints && !radiusKm) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 14.5, duration: 600 });
    }
  }, [properties]);

  // Update marker highlight styles smoothly without recreating DOM nodes
  useEffect(() => {
    markerMapRef.current.forEach(({ el, prop }, idx) => {
      const isActive = idx === hoveredIndex || idx === selectedIndex;
      styleMarkerElement(el, prop, isActive);
    });
  }, [hoveredIndex, selectedIndex]);

  // Open single MapLibre Popup when selectedIndex changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedIndex === null) {
      activePopupRef.current?.remove();
      activePopupRef.current = null;
      return;
    }

    const entry = markerMapRef.current.get(selectedIndex);
    if (!entry) return;
    const { prop } = entry;
    if (typeof prop.lat !== 'number' || typeof prop.lng !== 'number') return;

    activePopupRef.current?.remove();

    const distLabel =
      typeof prop.distance_km === 'number'
        ? `<span style="color:#3b82f6;">• ${prop.distance_km} km</span>`
        : '';
    const precisionLabel =
      prop.coord_precision === 'society'
        ? '<span style="font-size:10px;color:#10b981;">(Society pin)</span>'
        : prop.coord_precision === 'neighborhood'
        ? '<span style="font-size:10px;color:#94a3b8;">(Approx. area)</span>'
        : '';
    const firstPoi = prop.nearby_pois?.[0]
      ? `<div class="map-popup-poi">${escapeHtml(
          prop.nearby_pois[0].category
        )}: ${escapeHtml(prop.nearby_pois[0].name)} (${prop.nearby_pois[0].distance_km} km)</div>`
      : '';

    const popupEl = document.createElement('div');
    popupEl.style.minWidth = '215px';
    popupEl.innerHTML = `
      <div class="map-popup-rent">${escapeHtml(prop.rent)}</div>
      <div class="map-popup-title">${escapeHtml(prop.name)}</div>
      <div class="map-popup-sub">
        ${escapeHtml(prop.location)} ${distLabel} ${precisionLabel}
      </div>
      ${firstPoi}
      <div style="display:flex;gap:6px;font-size:11px;margin-bottom:8px;">
        <span class="map-popup-chip">${escapeHtml(prop.beds || 'N/A')} BHK</span>
        <span class="map-popup-chip">${escapeHtml(prop.area_sqft || 'N/A')}</span>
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
      extLink.className = 'map-popup-ext';
      btnRow.appendChild(extLink);
    }

    popupEl.appendChild(btnRow);

    const popup = new Popup({ offset: 18, closeOnClick: true })
      .setLngLat([prop.lng, prop.lat])
      .setDOMContent(popupEl)
      .addTo(map);

    activePopupRef.current = popup;
    map.easeTo({ center: [prop.lng, prop.lat], zoom: Math.max(map.getZoom(), 13.2), duration: 450 });
  }, [selectedIndex]);

  const resetCamera = () => {
    const map = mapRef.current;
    if (!map) return;
    if (radiusKm && radiusKm > 0) {
      const circleGeo = buildCircleGeoJson(center.lat, center.lng, radiusKm);
      const ring = circleGeo.features[0].geometry.coordinates[0] as [number, number][];
      const bounds = ring.reduce(
        (b: LngLatBounds, coord: [number, number]) => b.extend(coord),
        new LngLatBounds(ring[0], ring[0])
      );
      map.fitBounds(bounds, { padding: 36, maxZoom: 14.5, duration: 500 });
    } else {
      map.easeTo({
        center: [center.lng, center.lat],
        zoom: 12.2,
        pitch: is3D && mapTheme !== '2d' ? 46 : 0,
        bearing: is3D && mapTheme !== '2d' ? -14 : 0,
        duration: 500,
      });
    }
  };

  const radiusChoices: Array<{ label: string; value: number | null }> = [
    { label: '2 km', value: 2 },
    { label: '5 km', value: 5 },
    { label: '10 km', value: 10 },
    { label: '25 km', value: 25 },
    { label: 'All', value: null },
  ];

  return (
    <div className="relative w-full h-full min-h-[300px] sm:min-h-[360px] rounded-3xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl dark:shadow-2xl">
      <div ref={containerRef} className="w-full h-full min-h-[300px] sm:min-h-[360px]" />

      {/* Top overlay: Controls (2D/3D, Layers, Reset Camera, Radius) */}
      <div className="absolute top-3 left-12 right-2.5 sm:left-14 sm:right-3 z-[400] flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
        <div className="hidden sm:flex pointer-events-auto px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-950/85 backdrop-blur-md border border-slate-200 dark:border-white/15 text-[11px] text-slate-700 dark:text-slate-200 items-center gap-1.5 shadow-lg">
          <Crosshair className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400 shrink-0" />
          <span>Click or drag pin</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 ml-auto flex-wrap justify-end">
          {/* 2D / 3D Toggle */}
          <button
            type="button"
            onClick={() => {
              if (mapTheme === '2d') setMapTheme(appTheme === 'light' ? 'day' : 'night');
              setIs3D((v) => !v);
            }}
            title={is3D ? 'Switch to 2D Map' : 'Switch to 3D Buildings'}
            className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-[11px] font-bold flex items-center gap-1 shadow-lg transition-colors ${
              is3D && mapTheme !== '2d'
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-white/90 dark:bg-slate-950/85 border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>{is3D && mapTheme !== '2d' ? '3D' : '2D'}</span>
          </button>

          {/* Layers Menu (Night Atlas / Day Atlas / Basic 2D) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setLayersOpen((o) => !o)}
              title="Map Layers"
              className="px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-950/85 backdrop-blur-md border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 text-[11px] font-semibold flex items-center gap-1 shadow-lg"
            >
              <Layers className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300" />
              <span className="hidden md:inline">Layers</span>
            </button>
            {layersOpen && (
              <div className="absolute right-0 mt-1.5 w-36 rounded-2xl bg-white dark:bg-slate-950/95 border border-slate-200 dark:border-white/15 shadow-2xl p-1.5 space-y-1 z-[450]">
                {[
                  { id: 'night' as const, label: 'Night Atlas 3D', icon: Moon },
                  { id: 'day' as const, label: 'Day Atlas 3D', icon: Sun },
                  { id: '2d' as const, label: 'Basic 2D', icon: Box },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setMapTheme(opt.id);
                        setLayersOpen(false);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-2 text-left transition-colors ${
                        mapTheme === opt.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Reset Camera */}
          <button
            type="button"
            onClick={resetCamera}
            title="Re-center camera"
            className="p-1.5 rounded-xl bg-white/90 dark:bg-slate-950/85 backdrop-blur-md border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 shadow-lg"
          >
            <LocateFixed className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
          </button>

          {/* Radius Selector */}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/90 dark:bg-slate-950/85 backdrop-blur-md border border-slate-200 dark:border-white/15 shadow-lg">
            <Navigation className="hidden sm:block w-3.5 h-3.5 text-blue-500 dark:text-blue-400 ml-1 mr-0.5" />
            {radiusChoices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                onClick={() => onRadiusChange(choice.value)}
                className={`px-1.5 sm:px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  radiusKm === choice.value
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom overlay: Legend + Search This Area */}
      <div className="absolute bottom-4 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-950/85 backdrop-blur-md border border-slate-200 dark:border-white/10 text-[10px] text-slate-700 dark:text-slate-300 flex items-center gap-3 shadow-md">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> By Owner
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-500 dark:bg-sky-400 inline-block" /> Agent / Other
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
