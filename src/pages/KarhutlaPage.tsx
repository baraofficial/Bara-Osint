import React, { useState, useEffect, useCallback } from 'react';
import {
  Flame,
  Calendar,
  Layers,
  ZoomIn,
  ZoomOut,
  Key,
  RefreshCw,
  AlertCircle,
  Loader2,
} from 'lucide-react';

interface KarhutlaPageProps {
  onOpenApiKeyModal?: () => void;
  refreshTrigger?: number;
}

interface HotspotItem {
  id: string | number;
  lat: number;
  lon: number;
  title?: string;
  bright?: number;
  frp?: number | null;
  acqDate?: string;
  acqTime?: string;
  daynight?: string;
  conf: string;
  region: string;
  isIndonesia?: boolean;
}

interface KarhutlaResponse {
  mode: 'FIRMS_DIRECT' | 'NASA_EONET_PUBLIC';
  sensor: string;
  days: number;
  totalCount: number;
  idnCount?: number;
  todayCount: number;
  highConfCount: number;
  nominalCount: number;
  lowCount: number;
  avgFrp: number;
  dailyCounts: { day: string; fullDate: string; count: number }[];
  regions: { name: string; count: number; pct: number; sub: string }[];
  hotspots: HotspotItem[];
  updatedAt: string;
}

// Convert lat/lon to Indonesia SVG (lon 95..141, lat 6..-11)
function projectIndonesia(lat: number, lon: number) {
  const minLon = 94.5;
  const maxLon = 141.5;
  const maxLat = 6.5;
  const minLat = -11.5;
  const xPct = ((lon - minLon) / (maxLon - minLon)) * 100;
  const yPct = ((maxLat - lat) / (maxLat - minLat)) * 100;
  return { xPct, yPct };
}

export const KarhutlaPage: React.FC<KarhutlaPageProps> = ({ onOpenApiKeyModal, refreshTrigger }) => {
  const [activeFilter, setActiveFilter] = useState('Semua');
  const [timeFilter, setTimeFilter] = useState('7 Hari');
  const [selectedRegion, setSelectedRegion] = useState('Semua');
  const [zoomLevel, setZoomLevel] = useState(1);

  const [data, setData] = useState<KarhutlaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const hasKey = !!localStorage.getItem('nasa_firms_map_key');

  const timeToDays = (tr: string) => {
    if (tr === '24 Jam') return 1;
    if (tr === '3 Hari') return 3;
    if (tr === '10 Hari') return 10;
    return 7;
  };

  const fetchHotspots = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const key = localStorage.getItem('nasa_firms_map_key') || '';
      const sensor = localStorage.getItem('nasa_firms_sensor') || 'VIIRS_NOAA20_NRT';
      const days = timeToDays(timeFilter);

      const res = await fetch(`/api/osint/karhutla?days=${days}&sensor=${encodeURIComponent(sensor)}`, {
        headers: key ? { 'x-firms-key': key } : {},
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal memuat data satelit NASA');
      setData(json);
    } catch (e: any) {
      setError(e?.message || 'Gagal menghubungi NASA API');
    } finally {
      setLoading(false);
    }
  }, [timeFilter]);

  useEffect(() => {
    fetchHotspots();
  }, [fetchHotspots, refreshTrigger]);

  const filters = ['Semua', 'Intensitas tinggi', 'Siang', 'Malam', 'Indonesia'];
  const timeRanges = ['24 Jam', '3 Hari', '7 Hari', '10 Hari'];

  const filteredHotspots = (data?.hotspots || []).filter((hs) => {
    if (selectedRegion !== 'Semua' && hs.region !== selectedRegion) return false;
    if (activeFilter === 'Intensitas tinggi' && hs.conf !== 'Tinggi' && (hs.frp || 0) < 30) return false;
    if (activeFilter === 'Siang' && hs.daynight && hs.daynight !== 'D') return false;
    if (activeFilter === 'Malam' && hs.daynight && hs.daynight !== 'N') return false;
    if (activeFilter === 'Indonesia') {
      return hs.lat >= -11 && hs.lat <= 6 && hs.lon >= 95 && hs.lon <= 141;
    }
    return true;
  });

  const maxBarCount = Math.max(...(data?.dailyCounts || []).map((d) => d.count), 1);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#262626] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" />
            <h1 className="text-xl font-bold text-white tracking-tight">Karhutla Live</h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#161616] text-[#7C3AED] border border-[#262626]">
              {data?.mode === 'FIRMS_DIRECT' ? data.sensor : 'NASA EONET + FIRMS'}
            </span>
          </div>
          <p className="text-xs text-[#888888] mt-0.5">
            {data?.mode === 'FIRMS_DIRECT'
              ? 'Data titik panas langsung dari satelit NASA FIRMS untuk wilayah Indonesia'
              : 'Menampilkan event kebakaran hutan live dari NASA EONET v3. Masukkan NASA FIRMS MAP_KEY di tombol kanan atas untuk data hotspot 375m Indonesia.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenApiKeyModal && (
            <button
              onClick={onOpenApiKeyModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161616] hover:bg-[#1F1F1F] border border-[#262626] hover:border-[#7C3AED]/50 text-xs text-[#CCCCCC] transition-colors cursor-pointer"
            >
              <Key className="w-3.5 h-3.5 text-[#7C3AED]" />
              <span>{hasKey ? 'NASA Key: Aktif' : 'Input NASA Key'}</span>
              {hasKey && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
            </button>
          )}

          <button
            onClick={fetchHotspots}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] text-xs text-[#CCCCCC] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#7C3AED]' : ''}`} />
            <span>Sinkronkan</span>
          </button>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161616] border border-[#262626] text-xs text-[#CCCCCC]">
            <Calendar className="w-3.5 h-3.5 text-[#7C3AED]" />
            <span>{data ? new Date(data.updatedAt).toLocaleTimeString('id-ID') : 'Live'}</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          {onOpenApiKeyModal && (
            <button onClick={onOpenApiKeyModal} className="underline text-white shrink-0">
              Periksa API Key
            </button>
          )}
        </div>
      )}

      {/* 3 Kartu Statistik Utama */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] p-4 rounded-lg transition-colors">
          <span className="text-xs text-[#888888] font-medium">
            {data?.mode === 'FIRMS_DIRECT' ? `Total Hotspot (${timeFilter})` : 'Event Kebakaran Aktif (NASA EONET)'}
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-white font-mono">
              {data ? data.totalCount.toLocaleString('id-ID') : '—'}
            </span>
            <span className="text-[11px] text-amber-400 font-mono">
              {data?.mode === 'FIRMS_DIRECT' ? 'IDN' : `${data?.idnCount ?? 0} di Indonesia`}
            </span>
          </div>
          <p className="text-[11px] text-[#666666] mt-1">
            Sumber: {data?.sensor || 'NASA Satelit'}
          </p>
        </div>

        <div className="bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] p-4 rounded-lg transition-colors">
          <span className="text-xs text-[#888888] font-medium">Deteksi Hari Terakhir</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-amber-400 font-mono">
              {data ? data.todayCount.toLocaleString('id-ID') : '—'}
            </span>
            <span className="text-[11px] text-red-400 font-semibold px-1.5 py-0.5 rounded bg-red-950/40 border border-red-900/40">
              REAL-TIME
            </span>
          </div>
          <p className="text-[11px] text-[#666666] mt-1">
            {data?.mode === 'FIRMS_DIRECT' ? `Rata-rata FRP: ${data.avgFrp} MW` : 'Pembaruan otomatis NASA'}
          </p>
        </div>

        <div className="bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] p-4 rounded-lg transition-colors">
          <span className="text-xs text-[#888888] font-medium">Kepercayaan Tinggi (High Conf)</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-red-500 font-mono">
              {data ? data.highConfCount.toLocaleString('id-ID') : '—'}
            </span>
            <span className="text-[11px] text-[#888888]">
              dari {data ? data.totalCount.toLocaleString('id-ID') : 0}
            </span>
          </div>
          <p className="text-[11px] text-[#666666] mt-1">
            {data ? `${data.nominalCount} nominal • ${data.lowCount} rendah` : 'Memuat confidence'}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#121212] p-2.5 rounded-lg border border-[#262626]">
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.map((f) => {
            const isActive = activeFilter === f;
            return (
              <button
                key={f}
                onClick={() => setActiveFilter(f)}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-[#181818] text-[#888888] hover:text-white hover:bg-[#202020] border border-[#262626]'
                }`}
              >
                {f}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 bg-[#181818] p-1 rounded border border-[#262626]">
          {timeRanges.map((tr) => (
            <button
              key={tr}
              onClick={() => setTimeFilter(tr)}
              className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                timeFilter === tr ? 'bg-[#7C3AED] text-white' : 'text-[#888888] hover:text-white'
              }`}
            >
              {tr}
            </button>
          ))}
        </div>
      </div>

      {/* Grid: Bar Chart & Sebaran Wilayah */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#161616] border border-[#262626] rounded-lg p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
            <div>
              <h3 className="text-sm font-semibold text-white">Deteksi Per Hari</h3>
              <p className="text-[11px] text-[#777777]">Jumlah deteksi harian dari NASA API</p>
            </div>
            <span className="text-[11px] font-mono text-amber-400">
              {data?.mode === 'FIRMS_DIRECT' ? data.sensor : 'EONET v3'}
            </span>
          </div>

          <div className="mt-4 h-48 flex items-end justify-between gap-2 px-2 pt-4">
            {loading && !data ? (
              <div className="w-full h-full flex items-center justify-center">
                <Loader2 className="w-6 h-6 text-[#7C3AED] animate-spin" />
              </div>
            ) : (data?.dailyCounts || []).length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-[#777777]">
                Tidak ada deteksi pada rentang waktu ini
              </div>
            ) : (
              data!.dailyCounts.map((bar, idx) => {
                const pct = Math.max(8, Math.round((bar.count / maxBarCount) * 100));
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <div className="text-[10px] font-mono text-[#CCCCCC]">
                      {bar.count.toLocaleString('id-ID')}
                    </div>
                    <div
                      style={{ height: `${pct}%` }}
                      className="w-full bg-[#EA580C] hover:bg-[#F97316] rounded-t transition-all cursor-pointer"
                      title={`${bar.fullDate}: ${bar.count} deteksi`}
                    />
                    <span className="text-[10px] font-mono text-[#888888]">{bar.day}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Sebaran Wilayah */}
        <div className="lg:col-span-5 bg-[#161616] border border-[#262626] rounded-lg p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
            <h3 className="text-sm font-semibold text-white">Sebaran Wilayah</h3>
            <span className="text-[11px] font-mono text-[#888888]">
              {data ? `${data.totalCount.toLocaleString('id-ID')} DETEKSI` : '—'}
            </span>
          </div>

          <div className="mt-3 space-y-2.5 overflow-y-auto max-h-[220px]">
            <div
              onClick={() => setSelectedRegion('Semua')}
              className={`p-2 rounded cursor-pointer transition-colors border ${
                selectedRegion === 'Semua'
                  ? 'bg-[#1C1C1C] border-[#7C3AED]'
                  : 'bg-[#121212] border-[#222222] hover:bg-[#181818]'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-white">Semua Wilayah</span>
                <span className="font-mono text-amber-400 font-bold">
                  {data ? data.totalCount.toLocaleString('id-ID') : 0}
                </span>
              </div>
            </div>

            {(data?.regions || []).map((reg, idx) => {
              const isSelected = selectedRegion === reg.name;
              return (
                <div
                  key={idx}
                  onClick={() => setSelectedRegion(reg.name)}
                  className={`p-2 rounded cursor-pointer transition-colors border ${
                    isSelected
                      ? 'bg-[#1C1C1C] border-[#7C3AED]'
                      : 'bg-[#121212] border-[#222222] hover:bg-[#181818]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white">{reg.name}</span>
                    <span className="font-mono text-amber-400 font-bold">
                      {reg.count.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="mt-1.5 w-full bg-[#202020] h-1.5 rounded-full overflow-hidden">
                    <div className="bg-amber-500 h-full rounded-full" style={{ width: `${reg.pct}%` }} />
                  </div>
                  {reg.sub && <div className="mt-1 text-[10px] text-[#777777] font-mono">{reg.sub}</div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Peta Sebaran Satelit Indonesia */}
      <div className="bg-[#161616] border border-[#262626] rounded-lg p-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#7C3AED]" />
            <h3 className="text-sm font-semibold text-white">
              Peta Sebaran Hotspot Satelit - Indonesia ({filteredHotspots.filter((h) => h.lat >= -11 && h.lat <= 6 && h.lon >= 95 && h.lon <= 141).length} Titik di Indonesia)
            </h3>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              onClick={() => setZoomLevel((z) => Math.min(z + 0.2, 1.8))}
              className="p-1 rounded bg-[#202020] hover:bg-[#2A2A2A] text-white border border-[#2D2D2D]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoomLevel((z) => Math.max(z - 0.2, 0.8))}
              className="p-1 rounded bg-[#202020] hover:bg-[#2A2A2A] text-white border border-[#2D2D2D]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono text-[#888888] ml-2">ZOOM: {Math.round(zoomLevel * 100)}%</span>
          </div>
        </div>

        <div className="mt-3 relative h-[360px] bg-[#0A1118] border border-[#262626] rounded-lg overflow-hidden flex items-center justify-center">
          <div
            className="absolute inset-0 transition-transform duration-200"
            style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'center center' }}
          >
            <div className="absolute inset-0 bg-gradient-to-b from-[#091522] via-[#0b1c2e] to-[#08121d]" />
            <svg className="w-full h-full object-cover" viewBox="0 0 1000 500" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M10 15 Q90 80 185 245 Q160 270 130 240 Q40 130 5 55 Z" fill="#20422c" stroke="#326644" strokeWidth="1.5" />
              <path d="M220 340 Q320 360 410 385 Q395 405 310 390 Q235 370 215 350 Z" fill="#1e3d29" stroke="#326644" strokeWidth="1.5" />
              <path d="M310 100 Q415 80 485 150 Q495 255 395 275 Q305 260 295 180 Z" fill="#224830" stroke="#37724d" strokeWidth="1.5" />
              <path d="M510 155 Q560 140 555 215 Q600 205 585 280 Q535 280 520 225 Q490 210 510 155 Z" fill="#1c3a27" stroke="#2e5e3f" strokeWidth="1.5" />
              <path d="M430 390 Q560 405 680 395 Q670 415 550 415 Q440 410 430 390 Z" fill="#1b3624" stroke="#2d573b" strokeWidth="1" />
              <path d="M645 185 Q690 210 665 260 Q635 235 645 185 Z" fill="#183121" stroke="#274e35" strokeWidth="1" />
              <path d="M740 175 Q850 165 965 250 Q980 355 860 345 Q800 300 725 235 Z" fill="#20432c" stroke="#336846" strokeWidth="1.5" />
            </svg>

            {/* Real Coordinates Plotted */}
            {filteredHotspots
              .filter((hs) => hs.lat >= -11.5 && hs.lat <= 6.5 && hs.lon >= 94.5 && hs.lon <= 141.5)
              .map((hs) => {
                const { xPct, yPct } = projectIndonesia(hs.lat, hs.lon);
                return (
                  <div
                    key={hs.id}
                    style={{ top: `${yPct}%`, left: `${xPct}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer group"
                  >
                    <div className="relative flex items-center justify-center">
                      <span className="w-4 h-4 rounded-full bg-amber-500 opacity-50 animate-ping absolute" />
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-red-600" />
                    </div>
                    <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-20 whitespace-nowrap bg-black/95 border border-[#262626] rounded px-2 py-1 text-[10px] text-white font-mono shadow-xl">
                      <div className="font-bold text-amber-400">{hs.title || hs.region}</div>
                      <div className="text-[#AAAAAA]">
                        {hs.lat.toFixed(3)}, {hs.lon.toFixed(3)} • {hs.conf}
                        {hs.frp ? ` • FRP: ${hs.frp} MW` : ''}
                      </div>
                      <div className="text-[#777777]">{hs.acqDate} {hs.acqTime}</div>
                    </div>
                  </div>
                );
              })}
          </div>

          <div className="absolute bottom-3 left-3 bg-[#111111]/90 border border-[#262626] rounded p-2.5 text-[11px] font-mono text-[#CCCCCC] space-y-1">
            <div className="font-bold text-white text-xs">LEGENDA REAL-TIME</div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-red-500" />
              <span>Koordinat Satelit Aktif ({data?.mode === 'FIRMS_DIRECT' ? 'FIRMS' : 'EONET'})</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
