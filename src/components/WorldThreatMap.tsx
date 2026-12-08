import React, { useMemo, useState } from 'react';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

export interface ThreatMapNode {
  ip: string;
  country: string;
  city: string;
  lat: number;
  lon: number;
  isp: string;
  type: string;
}

interface WorldThreatMapProps {
  nodes: ThreatMapNode[];
}

const MAP_W = 1000;
const MAP_H = 500;
const INDONESIA_LAT = -2.5;
const INDONESIA_LON = 118.0;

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

interface CountryShape {
  id: string;
  name: string;
  d: string;
  isIndonesia: boolean;
}

export const WorldThreatMap: React.FC<WorldThreatMapProps> = ({ nodes }) => {
  const [selectedNode, setSelectedNode] = useState<ThreatMapNode | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [focusCenter, setFocusCenter] = useState<{ x: number; y: number }>({ x: 500, y: 235 });

  const countries = useMemo<CountryShape[]>(() => {
    const topo = countriesAtlas as unknown as Topology<{
      countries: GeometryCollection<{ name?: string }>;
    }>;
    const fc = feature(topo, topo.objects.countries);

    return fc.features
      .filter((f) => String(f.id) !== '010') // Exclude Antarctica for cleaner inhabited globe framing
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

  const idPt = useMemo(() => projectToSvg(INDONESIA_LAT, INDONESIA_LON), []);

  // Latitude & longitude graticule lines for real cartographic reference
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

  const viewBoxStr = useMemo(() => {
    const baseW = 1000;
    const baseH = 410;
    const minY = 28;
    const vw = baseW / zoom;
    const vh = baseH / zoom;
    const vx = Math.max(0, Math.min(baseW - vw, focusCenter.x - vw / 2));
    const vy = Math.max(minY, Math.min(minY + baseH - vh, focusCenter.y - vh / 2));
    return `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`;
  }, [zoom, focusCenter]);

  const activeInfo = selectedNode || nodes[0] || null;

  const handleSelectNode = (node: ThreatMapNode) => {
    setSelectedNode(node);
    const pt = projectToSvg(node.lat, node.lon);
    if (zoom > 1) {
      setFocusCenter({ x: pt.x, y: pt.y });
    }
  };

  return (
    <div className="mt-3 relative h-[300px] sm:h-[320px] bg-[#0B0B0D] border border-[#262626] rounded-lg overflow-hidden flex flex-col justify-between select-none">
      {/* Map Zoom Controls */}
      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 bg-[#141416]/95 border border-[#262626] rounded p-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
          title="Perbesar Peta"
          className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#202024] transition-colors cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
          title="Perkecil Peta"
          className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#202024] transition-colors cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setFocusCenter({ x: 500, y: 235 });
            setSelectedNode(null);
          }}
          title="Reset Peta"
          className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#202024] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Real Natural Earth Vector World Map */}
      <svg
        className="w-full h-full flex-1"
        viewBox={viewBoxStr}
        preserveAspectRatio="xMidYMid meet"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Ocean background */}
        <rect x="0" y="0" width={MAP_W} height={MAP_H} fill="#0B0B0D" />

        {/* Graticule grid lines (Latitude & Longitude) */}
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
              fill={c.isIndonesia ? '#4C1D95' : '#1D1D22'}
              stroke={c.isIndonesia ? '#7C3AED' : '#2E2E36'}
              strokeWidth={c.isIndonesia ? '0.9' : '0.45'}
              strokeLinejoin="round"
            >
              <title>{c.name}</title>
            </path>
          ))}
        </g>

        {/* Curved Threat Trajectory Arcs + Geolocated Attacker Nodes */}
        <g>
          {nodes.map((node, idx) => {
            const pt = projectToSvg(node.lat, node.lon);
            const dx = idPt.x - pt.x;
            const dy = idPt.y - pt.y;
            const dist = Math.hypot(dx, dy);
            const arcLift = Math.min(60, Math.max(12, dist * 0.2));
            const cx = (pt.x + idPt.x) / 2;
            const cy = Math.max(20, (pt.y + idPt.y) / 2 - arcLift);
            const isSelected = selectedNode?.ip === node.ip;

            return (
              <g
                key={`${node.ip}-${idx}`}
                className="cursor-pointer"
                onClick={() => handleSelectNode(node)}
                onMouseEnter={() => setSelectedNode(node)}
              >
                <path
                  d={`M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${idPt.x.toFixed(1)} ${idPt.y.toFixed(1)}`}
                  fill="none"
                  stroke={isSelected ? '#F87171' : '#EF4444'}
                  strokeWidth={isSelected ? '1.3' : '0.85'}
                  strokeDasharray="3 3"
                  opacity={isSelected ? 0.85 : 0.4}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 9 : 6.5}
                  fill="#EF4444"
                  opacity={isSelected ? 0.3 : 0.18}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 4 : 2.8}
                  fill="#EF4444"
                  stroke={isSelected ? '#FFFFFF' : '#0B0B0D'}
                  strokeWidth={isSelected ? '1' : '0.6'}
                />
                <title>{`${node.ip} (${node.city}, ${node.country}) • ${node.type}`}</title>
              </g>
            );
          })}
        </g>

        {/* Indonesia Reference Target Marker */}
        <g>
          <circle cx={idPt.x} cy={idPt.y} r="9" fill="#7C3AED" opacity="0.28" />
          <circle cx={idPt.x} cy={idPt.y} r="3.8" fill="#7C3AED" stroke="#FFFFFF" strokeWidth="1.2" />
          <title>Indonesia (Sensor Referensi)</title>
        </g>
      </svg>

      {/* Bottom Live Node Telemetry Bar */}
      <div className="bg-[#121215]/95 border-t border-[#262626] px-2.5 py-1.5 text-[10px] font-mono text-[#AAAAAA] flex flex-wrap items-center justify-between gap-2">
        {activeInfo ? (
          <span className="truncate">
            <span className="text-red-400 font-semibold">{activeInfo.ip}</span>{' '}
            <span className="text-[#888888]">
              ({activeInfo.city}, {activeInfo.country}) • {activeInfo.type}
            </span>
          </span>
        ) : (
          <span>Menunggu data GeoIP node...</span>
        )}
        <span className="text-[#7C3AED] shrink-0">Natural Earth • GeoIP Live</span>
      </div>
    </div>
  );
};
