import React, { useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import { ZoomIn, ZoomOut, RotateCcw, Move } from 'lucide-react';

export interface ThreatMapNode {
  ip: string;
  country: string;
  countryName?: string;
  city: string;
  lat: number;
  lon: number;
  isp: string;
  asn?: string;
  type: string;
  category?: 'c2' | 'scanner' | 'phishing';
  source?: string;
  detail?: string;
}

interface WorldThreatMapProps {
  nodes: ThreatMapNode[];
}

const MAP_W = 1000;
const MAP_H = 500;
const BASE_W = 1000;
const BASE_H = 410;
const BASE_MIN_Y = 28;
const DEFAULT_CENTER = { x: 500, y: BASE_MIN_Y + BASE_H / 2 };

export function projectToSvg(lat: number, lon: number): { x: number; y: number } {
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const clampedLon = Math.max(-180, Math.min(180, lon));
  const x = ((clampedLon + 180) / 360) * MAP_W;
  const y = ((90 - clampedLat) / 180) * MAP_H;
  return { x, y };
}

function ringToPath(ring: number[][]): string {
  if (!ring.length) return '';
  let d = '';
  let prevLon: number | null = null;

  for (let i = 0; i < ring.length; i++) {
    const [lon, lat] = ring[i];
    const { x, y } = projectToSvg(lat, lon);
    const cmd = i === 0 || (prevLon !== null && Math.abs(lon - prevLon) > 180) ? 'M' : 'L';
    d += `${cmd}${x.toFixed(2)},${y.toFixed(2)}`;
    prevLon = lon;
  }

  return `${d}Z`;
}

function geometryToPath(geometry: any): string {
  if (!geometry) return '';
  if (geometry.type === 'Polygon') {
    return (geometry.coordinates as number[][][]).map(ringToPath).join(' ');
  }
  if (geometry.type === 'MultiPolygon') {
    return (geometry.coordinates as number[][][][])
      .map((poly) => poly.map(ringToPath).join(' '))
      .join(' ');
  }
  return '';
}

function clampCenter(center: { x: number; y: number }, zoomLevel: number): { x: number; y: number } {
  const vw = BASE_W / zoomLevel;
  const vh = BASE_H / zoomLevel;
  const minX = vw * 0.3;
  const maxX = BASE_W - vw * 0.3;
  const minY = BASE_MIN_Y + vh * 0.3;
  const maxY = BASE_MIN_Y + BASE_H - vh * 0.3;
  return {
    x: Math.max(minX, Math.min(maxX, center.x)),
    y: Math.max(minY, Math.min(maxY, center.y)),
  };
}

function getCategoryColor(category?: 'c2' | 'scanner' | 'phishing'): string {
  if (category === 'c2') return '#A855F7';
  if (category === 'phishing') return '#F59E0B';
  return '#EF4444';
}

interface CountryShape {
  id: string;
  name: string;
  d: string;
  isIndonesia: boolean;
}

export const WorldThreatMap: React.FC<WorldThreatMapProps> = ({ nodes }) => {
  const [selectedNode, setSelectedNode] = useState<ThreatMapNode | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [focusCenter, setFocusCenter] = useState<{ x: number; y: number }>(DEFAULT_CENTER);
  const [isDragging, setIsDragging] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    center: { x: number; y: number };
    moved: boolean;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
  } | null>(null);
  const ignoreNextClickRef = useRef(false);

  const countries = useMemo<CountryShape[]>(() => {
    const topo = countriesAtlas as unknown as Topology<{
      countries: GeometryCollection<{ name?: string }>;
    }>;
    const fc = feature(topo, topo.objects.countries);

    return fc.features
      .filter((f) => String(f.id) !== '010')
      .map((f, idx) => {
        const id = String(f.id ?? idx);
        const name = f.properties?.name || `Region ${id}`;
        return {
          id,
          name,
          d: geometryToPath(f.geometry),
          isIndonesia: id === '360',
        };
      })
      .filter((c) => c.d.length > 0);
  }, []);

  const graticules = useMemo(() => {
    const lats = [-30, 0, 30, 60];
    const lons = [-120, -60, 0, 60, 120];
    return {
      horizontals: lats.map((lat) => ({
        lat,
        y: projectToSvg(lat, 0).y,
        isEquator: lat === 0,
      })),
      verticals: lons.map((lon) => ({
        lon,
        x: projectToSvg(0, lon).x,
        isMeridian: lon === 0,
      })),
    };
  }, []);

  const viewBox = useMemo(() => {
    const vw = BASE_W / zoom;
    const vh = BASE_H / zoom;
    const clamped = clampCenter(focusCenter, zoom);
    const vx = clamped.x - vw / 2;
    const vy = clamped.y - vh / 2;
    return {
      vw,
      vh,
      str: `${vx.toFixed(2)} ${vy.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`,
    };
  }, [zoom, focusCenter]);

  const activeInfo =
    (selectedNode && nodes.find((n) => n.ip === selectedNode.ip)) || nodes[0] || null;

  const updateZoom = (nextZoomRaw: number) => {
    const nextZoom = Math.max(1, Math.min(5, Number(nextZoomRaw.toFixed(2))));
    setZoom(nextZoom);
    setFocusCenter((prev) => clampCenter(prev, nextZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        center: clampCenter(focusCenter, zoom),
        moved: false,
      };
      pinchStartRef.current = null;
      setIsDragging(true);
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values()) as { x: number; y: number }[];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist: Math.max(dist, 1), zoom };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values()) as { x: number; y: number }[];
      const newDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = pinchStartRef.current.zoom * (newDist / pinchStartRef.current.dist);
      updateZoom(nextZoom);
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current && svgRef.current) {
      const dxPx = e.clientX - dragStartRef.current.clientX;
      const dyPx = e.clientY - dragStartRef.current.clientY;
      if (Math.hypot(dxPx, dyPx) > 4) {
        dragStartRef.current.moved = true;
      }

      const rect = svgRef.current.getBoundingClientRect();
      const scale = Math.min(rect.width / viewBox.vw, rect.height / viewBox.vh) || 1;
      const dxSvg = dxPx / scale;
      const dySvg = dyPx / scale;

      setFocusCenter(
        clampCenter(
          {
            x: dragStartRef.current.center.x - dxSvg,
            y: dragStartRef.current.center.y - dySvg,
          },
          zoom
        )
      );
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragStartRef.current?.moved) {
      ignoreNextClickRef.current = true;
      setTimeout(() => {
        ignoreNextClickRef.current = false;
      }, 60);
    }

    pointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0] as { x: number; y: number };
      dragStartRef.current = {
        clientX: remaining.x,
        clientY: remaining.y,
        center: clampCenter(focusCenter, zoom),
        moved: false,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
      pinchStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handleSelectNode = (node: ThreatMapNode) => {
    if (ignoreNextClickRef.current) return;
    setSelectedNode(node);
  };

  return (
    <div className="mt-3 relative h-[310px] sm:h-[330px] bg-[#0B0B0D] border border-[#262626] rounded-lg overflow-hidden flex flex-col justify-between select-none">
      {/* Top-Left Drag Hint */}
      <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none flex items-center gap-1.5 bg-[#141416]/90 border border-[#262626] rounded px-2 py-1 text-[10px] font-mono text-[#999999]">
        <Move className="w-3 h-3 text-[#7C3AED]" />
        <span>Geser Peta • {zoom.toFixed(1)}x</span>
      </div>

      {/* Top-Right Map Zoom & Reset Controls */}
      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 bg-[#141416]/95 border border-[#262626] rounded p-1">
        <button
          type="button"
          onClick={() => updateZoom(zoom + 0.5)}
          title="Perbesar Peta"
          className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#202024] transition-colors cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => updateZoom(zoom - 0.5)}
          title="Perkecil Peta"
          className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#202024] transition-colors cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setFocusCenter(DEFAULT_CENTER);
            setSelectedNode(null);
          }}
          title="Reset Posisi & Zoom"
          className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#202024] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Real Natural Earth Vector World Map (Draggable & Pinch-Zoomable) */}
      <svg
        ref={svgRef}
        className={`w-full h-full flex-1 touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        viewBox={viewBox.str}
        preserveAspectRatio="xMidYMid meet"
        xmlns="http://www.w3.org/2000/svg"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        <rect x="-400" y="-200" width={MAP_W + 800} height={MAP_H + 400} fill="#0B0B0D" />

        {/* Graticule grid lines */}
        <g>
          {graticules.horizontals.map((g) => (
            <line
              key={`lat-${g.lat}`}
              x1="0"
              y1={g.y}
              x2={MAP_W}
              y2={g.y}
              stroke={g.isEquator ? '#27272E' : '#18181D'}
              strokeWidth={g.isEquator ? '0.8' : '0.5'}
              strokeDasharray={g.isEquator ? '4 4' : undefined}
            />
          ))}
          {graticules.verticals.map((g) => (
            <line
              key={`lon-${g.lon}`}
              x1={g.x}
              y1="0"
              x2={g.x}
              y2={MAP_H}
              stroke={g.isMeridian ? '#27272E' : '#18181D'}
              strokeWidth={g.isMeridian ? '0.8' : '0.5'}
              strokeDasharray={g.isMeridian ? '4 4' : undefined}
            />
          ))}
        </g>

        {/* Real 176 World Countries (Natural Earth 110m) */}
        <g>
          {countries.map((c) => (
            <path
              key={c.id}
              d={c.d}
              fill={c.isIndonesia ? '#3B1D7A' : '#1D1D22'}
              stroke={c.isIndonesia ? '#7C3AED' : '#2E2E36'}
              strokeWidth={c.isIndonesia ? '0.85' : '0.45'}
              strokeLinejoin="round"
            >
              <title>{c.name}</title>
            </path>
          ))}
        </g>

        {/* Real Geolocated Active Threat Nodes (Zero Dummy Arcs/Points) */}
        <g>
          {nodes.map((node, idx) => {
            const pt = projectToSvg(node.lat, node.lon);
            const color = getCategoryColor(node.category);
            const isSelected = activeInfo?.ip === node.ip;

            return (
              <g
                key={`${node.ip}-${idx}`}
                className="cursor-pointer"
                onClick={() => handleSelectNode(node)}
                onMouseEnter={() => {
                  if (!isDragging) setSelectedNode(node);
                }}
              >
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 9 / Math.sqrt(zoom) : 6 / Math.sqrt(zoom)}
                  fill={color}
                  opacity={isSelected ? 0.32 : 0.18}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 4.2 / Math.sqrt(zoom) : 2.9 / Math.sqrt(zoom)}
                  fill={color}
                  stroke={isSelected ? '#FFFFFF' : '#0B0B0D'}
                  strokeWidth={(isSelected ? 1.1 : 0.6) / Math.sqrt(zoom)}
                />
                <title>
                  {`${node.ip} — ${node.city}, ${node.countryName || node.country} (${node.isp}) • ${node.type} [${node.source || 'Live'}]`}
                </title>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Bottom Live Node Telemetry & Category Legend */}
      <div className="bg-[#121215]/95 border-t border-[#262626] px-2.5 py-1.5 text-[10px] font-mono text-[#AAAAAA] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        {activeInfo ? (
          <div className="truncate">
            <span
              className="font-semibold"
              style={{ color: getCategoryColor(activeInfo.category) }}
            >
              {activeInfo.ip}
            </span>{' '}
            <span className="text-[#CCCCCC]">
              ({activeInfo.city}, {activeInfo.country})
            </span>{' '}
            <span className="text-[#888888]">
              • {activeInfo.isp} • {activeInfo.type}
              {activeInfo.detail ? ` (${activeInfo.detail})` : ''}
            </span>
          </div>
        ) : (
          <span>Memuat koordinat GeoIP ancaman aktif...</span>
        )}

        <div className="flex items-center gap-3 shrink-0 text-[10px]">
          <span className="flex items-center gap-1 text-[#999999]">
            <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
            Attacker
          </span>
          <span className="flex items-center gap-1 text-[#999999]">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            Phishing
          </span>
          <span className="flex items-center gap-1 text-[#999999]">
            <span className="w-2 h-2 rounded-full bg-[#A855F7]" />
            Botnet C2
          </span>
        </div>
      </div>
    </div>
  );
};
