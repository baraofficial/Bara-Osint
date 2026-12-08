import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  Server,
  Fish,
  AlertTriangle,
  Globe,
  ExternalLink,
  RefreshCw,
  Terminal,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { fetchApiJson } from '../utils/api';
import { WorldThreatMap } from '../components/WorldThreatMap';

interface CyberPatrolData {
  updatedAt: string;
  stats: {
    totalKev: number;
    totalPhish: number;
    totalC2: number;
    totalSansReports: number;
    activeSensors: number;
    blocklist15m?: number;
    cisaCatalogVersion: string;
  };
  recentThreats: {
    name: string;
    type: string;
    status: string;
    url: string;
    timestamp: string;
    tag: string;
    source: string;
  }[];
  attackLogs: {
    time: string;
    sourceIp: string;
    reports: number;
    targets: number | string;
    attack: string;
    source: string;
    action: string;
  }[];
  mapNodes: {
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
  }[];
  trend: {
    month: string;
    vuln: number;
    ransomware: number;
  }[];
  sources: {
    feodo: boolean;
    openphish: boolean;
    cisa: boolean;
    sans: boolean;
    blocklist?: boolean;
  };
}

export const CyberPatrolPage: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState('Beranda');
  const [data, setData] = useState<CyberPatrolData | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoSync, setAutoSync] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedThreatUrl, setSelectedThreatUrl] = useState<string | null>(null);

  const subTabs = ['Beranda', 'C2 & Malware', 'Phishing Feed', 'CISA KEV', 'Log Sensor'];

  const fetchFeed = useCallback(async (force = false, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const json = await fetchApiJson<CyberPatrolData>(
        `/api/osint/cyber-patrol${force ? '?refresh=1' : ''}`
      );
      setData(json);
    } catch (e: any) {
      if (!silent) {
        setError(e?.message || 'Koneksi ke feed intelijen terputus');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeed(false);
  }, [fetchFeed]);

  useEffect(() => {
    if (!autoSync) return;
    const timer = setInterval(() => {
      fetchFeed(true, true);
    }, 30_000);
    return () => clearInterval(timer);
  }, [autoSync, fetchFeed]);

  const filteredThreats = (data?.recentThreats || []).filter((t) => {
    if (activeSubTab === 'C2 & Malware') return t.type === 'C2 Server';
    if (activeSubTab === 'Phishing Feed') return t.type === 'Phishing';
    if (activeSubTab === 'CISA KEV') return t.type === 'Exploit KEV';
    return true;
  });

  // Compute SVG polyline points from real CISA KEV monthly trend
  const trendPoints = (() => {
    const items = data?.trend || [];
    if (items.length < 2) return { vulnPts: '', ransomPts: '', maxVal: 1 };
    const maxVal = Math.max(...items.map((i) => i.vuln), 1);
    const vulnPts = items
      .map((item, idx) => {
        const x = (idx / (items.length - 1)) * 200;
        const y = 72 - (item.vuln / maxVal) * 60;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const ransomPts = items
      .map((item, idx) => {
        const x = (idx / (items.length - 1)) * 200;
        const y = 72 - (item.ransomware / maxVal) * 60;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return { vulnPts, ransomPts, maxVal };
  })();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#262626] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white tracking-tight">Cyber Patrol AI</h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#161616] text-[#7C3AED] border border-[#262626]">
              LIVE FEED
            </span>
          </div>
          <p className="text-xs text-[#888888] mt-0.5">
            Agregasi real-time dari abuse.ch FeodoTracker, OpenPhish, CISA KEV, SANS DShield, dan Blocklist.de
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setAutoSync((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs border transition-colors cursor-pointer ${
              autoSync
                ? 'bg-[#7C3AED]/15 text-[#C4B5FD] border-[#7C3AED]/50'
                : 'bg-[#161616] text-[#888888] border-[#262626]'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${autoSync ? 'bg-emerald-400 animate-pulse' : 'bg-[#666666]'}`} />
            <span>Auto 30s</span>
          </button>
          <button
            onClick={() => fetchFeed(true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161616] hover:bg-[#1E1E1E] text-xs text-[#CCCCCC] border border-[#262626] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#7C3AED]' : ''}`} />
            <span>Segarkan Live</span>
          </button>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161616] border border-[#262626] text-xs">
            <span className={`w-2 h-2 rounded-full ${error ? 'bg-red-500' : 'bg-emerald-500 animate-pulse'}`} />
            <span className="text-[#A0A0A0]">
              {data ? `Update ${new Date(data.updatedAt).toLocaleTimeString('id-ID')}` : 'Menghubungkan...'}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-nav horizontal tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-[#262626]">
        {subTabs.map((tab) => {
          const isActive = activeSubTab === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveSubTab(tab)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-[#1A1A1A] text-white border border-[#262626]'
                  : 'text-[#888888] hover:text-[#DDDDDD] hover:bg-[#161616]'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => fetchFeed(true)} className="underline text-white">
            Coba lagi
          </button>
        </div>
      )}

      {/* 4 Statistik Cards (Real counts from live feeds) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] p-4 rounded-lg transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#888888] font-medium">Kerentanan KEV (CISA)</span>
            <ShieldAlert className="w-4 h-4 text-[#7C3AED]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-white font-mono">
              {data ? data.stats.totalKev.toLocaleString('id-ID') : '—'}
            </span>
            <span className="text-[11px] text-[#7C3AED] font-mono">
              {data ? `v${data.stats.cisaCatalogVersion}` : ''}
            </span>
          </div>
          <p className="text-[11px] text-[#666666] mt-1">Known Exploited Vulnerabilities aktif</p>
        </div>

        <div className="bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] p-4 rounded-lg transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#888888] font-medium">Botnet C2 Aktif</span>
            <Server className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-white font-mono">
              {data ? data.stats.totalC2.toLocaleString('id-ID') : '—'}
            </span>
            <span className="text-[11px] text-emerald-400">FeodoTracker</span>
          </div>
          <p className="text-[11px] text-[#666666] mt-1">Server C2 direkomendasikan diblokir</p>
        </div>

        <div className="bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] p-4 rounded-lg transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#888888] font-medium">URL Phishing Aktif</span>
            <Fish className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-white font-mono">
              {data ? data.stats.totalPhish.toLocaleString('id-ID') : '—'}
            </span>
            <span className="text-[11px] text-amber-400 font-medium">OpenPhish Feed</span>
          </div>
          <p className="text-[11px] text-[#666666] mt-1">Situs phishing terverifikasi aktif</p>
        </div>

        <div className="bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] p-4 rounded-lg transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#888888] font-medium">Laporan Sensor DShield</span>
            <AlertTriangle className="w-4 h-4 text-red-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-white font-mono">
              {data ? data.stats.totalSansReports.toLocaleString('id-ID') : '—'}
            </span>
            <span className="text-[11px] text-red-400 font-semibold px-1.5 py-0.5 rounded bg-red-950/40 border border-red-900/40">
              {data ? `${data.stats.activeSensors} TOP IP` : 'LIVE'}
            </span>
          </div>
          <p className="text-[11px] text-[#666666] mt-1">Laporan serangan sensor global SANS</p>
        </div>
      </div>

      {/* 2 Kolom: Kiri Ancaman Terbaru, Kanan Peta Serangan Siber Real-Time */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Kolom Kiri */}
        <div className="lg:col-span-5 bg-[#161616] border border-[#262626] rounded-lg p-4 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#7C3AED]" />
              <h3 className="text-sm font-semibold text-white">Ancaman Terbaru (Real-Time)</h3>
            </div>
            <span className="text-[11px] text-[#777777] font-mono">
              {filteredThreats.length} ITEM
            </span>
          </div>

          {loading && !data ? (
            <div className="flex-1 flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 text-[#7C3AED] animate-spin" />
            </div>
          ) : (
            <div className="divide-y divide-[#222222] overflow-y-auto max-h-[380px]">
              {filteredThreats.map((item, idx) => (
                <div
                  key={`${item.url}-${idx}`}
                  onClick={() => setSelectedThreatUrl(item.url)}
                  className={`py-3 px-1.5 cursor-pointer transition-colors rounded ${
                    selectedThreatUrl === item.url ? 'bg-[#1F1F1F]' : 'hover:bg-[#1A1A1A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          item.status === 'high'
                            ? 'bg-red-500'
                            : item.status === 'medium'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                      <span className="text-xs font-bold text-white truncate">{item.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#202020] text-[#999999] border border-[#2B2B2B] shrink-0">
                        {item.type}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-[#777777] shrink-0">{item.timestamp}</span>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="text-[11px] font-mono text-[#888888] truncate">{item.url}</div>
                    <span className="text-[10px] font-mono text-[#7C3AED] bg-[#7C3AED]/10 px-1.5 py-0.5 rounded border border-[#7C3AED]/30 shrink-0">
                      {item.tag}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 mt-auto border-t border-[#262626] flex items-center justify-between text-[11px] text-[#777777]">
            <span>Sumber: FeodoTracker • OpenPhish • CISA</span>
            <span className="text-[#7C3AED] flex items-center gap-1 font-mono">
              <span>LIVE</span>
              <ExternalLink className="w-3 h-3" />
            </span>
          </div>
        </div>

        {/* Kolom Kanan: Peta Serangan Siber Real-Time */}
        <div className="lg:col-span-7 bg-[#161616] border border-[#262626] rounded-lg p-4 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#7C3AED]" />
              <h3 className="text-sm font-semibold text-white">Peta Node Ancaman Global</h3>
            </div>
            <span className="flex items-center gap-1.5 text-[11px] text-red-400 font-mono">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
              LIVE GEO-IP ({data?.mapNodes.length || 0} NODE)
            </span>
          </div>

          <WorldThreatMap nodes={data?.mapNodes || []} />

          <div className="mt-3 grid grid-cols-3 gap-2 pt-2 border-t border-[#262626] text-center">
            <div className="p-2 rounded bg-[#0F0F0F] border border-[#262626]">
              <div className="text-[10px] text-[#777777]">FeodoTracker C2</div>
              <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">
                {data?.sources.feodo ? 'TERHUBUNG' : 'OFFLINE'}
              </div>
            </div>
            <div className="p-2 rounded bg-[#0F0F0F] border border-[#262626]">
              <div className="text-[10px] text-[#777777]">OpenPhish</div>
              <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">
                {data?.sources.openphish ? 'TERHUBUNG' : 'OFFLINE'}
              </div>
            </div>
            <div className="p-2 rounded bg-[#0F0F0F] border border-[#262626]">
              <div className="text-[10px] text-[#777777]">SANS & Blocklist 15m</div>
              <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">
                {data?.sources.sans || data?.sources.blocklist ? 'TERHUBUNG' : 'OFFLINE'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bawah: Tabel Log Sensor + Grafik Tren KEV */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-[#161616] border border-[#262626] rounded-lg p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#7C3AED]" />
              <h3 className="text-sm font-semibold text-white">Log Sensor & Attacker IP (SANS DShield / Feodo)</h3>
            </div>
            <span className="text-[11px] font-mono text-[#666666]">REAL-TIME STREAM</span>
          </div>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#262626] text-[#777777] font-mono text-[11px]">
                  <th className="py-2 px-2">WAKTU / SEEN</th>
                  <th className="py-2 px-2">IP SUMBER</th>
                  <th className="py-2 px-2">LAPORAN</th>
                  <th className="py-2 px-2">SUMBER FEED</th>
                  <th className="py-2 px-2">KLASIFIKASI</th>
                  <th className="py-2 px-2 text-right">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202020] font-mono text-[11px]">
                {(data?.attackLogs || []).map((log, idx) => (
                  <tr key={idx} className="hover:bg-[#1A1A1A] transition-colors">
                    <td className="py-2 px-2 text-[#888888]">{log.time}</td>
                    <td className="py-2 px-2 text-red-400 font-semibold">{log.sourceIp}</td>
                    <td className="py-2 px-2 text-emerald-400">{Number(log.reports).toLocaleString('id-ID')}</td>
                    <td className="py-2 px-2 text-[#AAAAAA]">{log.source}</td>
                    <td className="py-2 px-2 text-white font-sans">{log.attack}</td>
                    <td className="py-2 px-2 text-right">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-950/60 text-red-400 border border-red-900/40">
                        {log.action}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Grafik Garis Tren CISA KEV Bulanan */}
        <div className="lg:col-span-4 bg-[#161616] border border-[#262626] rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
              <h3 className="text-sm font-semibold text-white">Tren CVE Eksploitasi (8 Bulan)</h3>
              <span className="text-[10px] font-mono text-emerald-400">CISA KEV</span>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-[#888888]">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-1 rounded-full bg-emerald-400" />
                <span>Total KEV</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-1 rounded-full bg-amber-400" />
                <span>Ransomware</span>
              </div>
            </div>

            <div className="mt-4 h-32 w-full relative flex items-end">
              {trendPoints.vulnPts ? (
                <svg className="w-full h-full overflow-visible" viewBox="0 0 200 80" fill="none">
                  <line x1="0" y1="20" x2="200" y2="20" stroke="#262626" strokeDasharray="3 3" />
                  <line x1="0" y1="50" x2="200" y2="50" stroke="#262626" strokeDasharray="3 3" />
                  <line x1="0" y1="75" x2="200" y2="75" stroke="#262626" />
                  <polyline fill="none" stroke="#10B981" strokeWidth="2" points={trendPoints.vulnPts} />
                  <polyline fill="none" stroke="#F59E0B" strokeWidth="2" points={trendPoints.ransomPts} />
                </svg>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-[#666666]">
                  Memuat tren...
                </div>
              )}
            </div>

            <div className="flex justify-between text-[10px] font-mono text-[#666666] mt-2">
              {(data?.trend || []).filter((_, i, arr) => i === 0 || i === Math.floor(arr.length / 2) || i === arr.length - 1).map((t) => (
                <span key={t.month}>{t.month}</span>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#262626] mt-4 flex items-center justify-between text-xs">
            <span className="text-[#888888]">Katalog Aktif:</span>
            <span className="font-mono font-bold text-white">{data?.stats.totalKev || 0} CVE</span>
          </div>
        </div>
      </div>
    </div>
  );
};
