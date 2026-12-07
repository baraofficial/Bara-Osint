import React, { useState, useEffect, useCallback } from 'react';
import {
  Video,
  Search,
  Key,
  ExternalLink,
  Loader2,
  AlertCircle,
  Play,
} from 'lucide-react';
import { CCTV_PORTALS } from '../data/referenceData';
import { addHistory } from '../utils/history';
import { fetchApiJson } from '../utils/api';

interface StreamResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
  source: string;
}

export const CctvPublikPage: React.FC = () => {
  const [streamQuery, setStreamQuery] = useState('Surabaya');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('baraosint_yt_key') || '');
  const [portalFilter, setPortalFilter] = useState('');
  const [streams, setStreams] = useState<StreamResult[]>([]);
  const [activeStream, setActiveStream] = useState<StreamResult | null>(null);
  const [loadingStreams, setLoadingStreams] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchMode, setSearchMode] = useState<string>('PUBLIC_KEYLESS');

  const searchStreams = useCallback(
    async (queryText: string) => {
      const q = queryText.trim() || 'Indonesia';
      setLoadingStreams(true);
      setError(null);
      try {
        const json = await fetchApiJson<{ streams: StreamResult[]; mode?: string }>(
          `/api/osint/cctv-search?q=${encodeURIComponent(q)}`,
          {
            headers: apiKey.trim() ? { 'x-yt-key': apiKey.trim() } : {},
          }
        );
        const list: StreamResult[] = json.streams || [];
        setStreams(list);
        setSearchMode(json.mode || 'PUBLIC_KEYLESS');
        if (list.length > 0) {
          setActiveStream(list[0]);
        }
        addHistory(q, 'CCTV Publik', `${list.length} LIVE STREAM`);
      } catch (e: any) {
        setError(e?.message || 'Gagal memuat stream YouTube live');
      } finally {
        setLoadingStreams(false);
      }
    },
    [apiKey]
  );

  useEffect(() => {
    searchStreams('Indonesia');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleKeyChange = (val: string) => {
    setApiKey(val);
    if (val.trim()) {
      localStorage.setItem('baraosint_yt_key', val.trim());
    } else {
      localStorage.removeItem('baraosint_yt_key');
    }
  };

  const filteredPortals = CCTV_PORTALS.map((group) => {
    const items = group.items.filter(
      (it) =>
        it.name.toLowerCase().includes(portalFilter.toLowerCase()) ||
        it.city.toLowerCase().includes(portalFilter.toLowerCase()) ||
        group.province.toLowerCase().includes(portalFilter.toLowerCase())
    );
    return { ...group, items };
  }).filter((group) => group.items.length > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[#262626] pb-4">
        <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">
          PUBLIC SOURCES
        </span>
        <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">
          CCTV publik Indonesia
        </h1>
        <p className="text-xs text-[#888888] mt-1 max-w-2xl leading-relaxed">
          Portal ATCS resmi pemerintah daerah plus pencarian YouTube Live CCTV real-time. Pencarian publik berjalan tanpa API key.
        </p>
      </div>

      {/* Form Fields: Cari live stream + YouTube API key */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#CCCCCC]">Cari live stream CCTV kota</label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                value={streamQuery}
                onChange={(e) => setStreamQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchStreams(streamQuery)}
                placeholder="Surabaya, Jakarta, Malioboro, Bali..."
                className="w-full bg-[#121212] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-[#555555]"
              />
            </div>
            <button
              onClick={() => searchStreams(streamQuery)}
              disabled={loadingStreams}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {loadingStreams ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Cari Live'}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[#CCCCCC]">
              YouTube API key <span className="text-[#777777] font-normal">(opsional)</span>
            </label>
            <span className="text-[10px] text-[#777777]">
              Mode: {searchMode === 'API_KEY' ? 'YouTube Data API v3' : 'Publik Tanpa Key'}
            </span>
          </div>
          <div className="relative">
            <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
            <input
              type="password"
              value={apiKey}
              onChange={(e) => handleKeyChange(e.target.value)}
              placeholder="Kosongkan - pencarian publik tetap jalan"
              className="w-full bg-[#121212] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-[#555555]"
            />
          </div>
          <p className="text-[11px] text-[#666666] leading-tight">
            Kosongkan jika menggunakan pencarian publik langsung. Isi dengan YouTube Data API v3 key pribadi bila diperlukan.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Live YouTube Video Embed Container */}
      <div className="bg-[#161616] border border-[#262626] rounded-lg overflow-hidden">
        <div className="p-4 border-b border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-3 h-3 rounded-full bg-red-600 animate-pulse shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                {activeStream?.title || 'Pilih atau cari live stream CCTV Indonesia'}
              </h3>
              <div className="flex items-center gap-2 mt-0.5 text-xs text-[#888888]">
                <span>{activeStream?.source || 'YouTube Live'}</span>
                {activeStream && (
                  <>
                    <span className="text-[#444444]">•</span>
                    <span className="text-emerald-400 font-mono">ID: {activeStream.videoId}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <a
            href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`cctv ${streamQuery} live`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-[#7C3AED] hover:text-[#9F67FF] font-medium shrink-0"
          >
            <span>Buka di YouTube</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Real Embedded Live Player */}
        <div className="relative aspect-video max-h-[480px] w-full bg-black flex items-center justify-center">
          {loadingStreams ? (
            <div className="flex flex-col items-center gap-2 text-xs text-[#888888]">
              <Loader2 className="w-8 h-8 text-[#7C3AED] animate-spin" />
              <span>Mencari siaran langsung CCTV...</span>
            </div>
          ) : activeStream ? (
            <iframe
              key={activeStream.videoId}
              className="w-full h-full"
              src={`https://www.youtube.com/embed/${activeStream.videoId}?autoplay=1&mute=1&rel=0`}
              title={activeStream.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div className="text-xs text-[#777777]">Belum ada siaran aktif dipilih</div>
          )}
        </div>

        {/* Live Search Result Switcher Strip */}
        {streams.length > 0 && (
          <div className="p-3 bg-[#111111] border-t border-[#262626] flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-mono text-[#777777] shrink-0">HASIL LIVE ({streams.length}):</span>
            {streams.map((st) => {
              const selected = activeStream?.videoId === st.videoId;
              return (
                <button
                  key={st.videoId}
                  onClick={() => setActiveStream(st)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#7C3AED] text-white font-semibold'
                      : 'bg-[#181818] hover:bg-[#222222] text-[#CCCCCC] border border-[#262626]'
                  }`}
                >
                  <Play className="w-3 h-3 shrink-0" />
                  <span className="max-w-[200px] truncate">{st.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Portal ATCS / DISHUB Resmi */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Portal ATCS / DISHUB Resmi Daerah
            </h2>
            <p className="text-xs text-[#888888]">
              Klik "Putar Live" untuk mencari stream kota tersebut, atau "Portal Resmi" untuk membuka situs Dishub daerah
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
            <input
              type="text"
              value={portalFilter}
              onChange={(e) => setPortalFilter(e.target.value)}
              placeholder="Filter kota / provinsi..."
              className="w-full bg-[#161616] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#555555]"
            />
          </div>
        </div>

        <div className="space-y-5">
          {filteredPortals.map((group) => (
            <div key={group.province} className="space-y-2">
              <div className="text-xs font-bold text-[#AAAAAA] tracking-wider uppercase flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#7C3AED]" />
                <span>{group.province}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="group bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] hover:border-[#383838] p-3 rounded-lg transition-all flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded bg-[#121212] border border-[#262626] flex items-center justify-center text-[#7C3AED] shrink-0">
                        <Video className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{item.name}</div>
                        <div className="text-[11px] text-[#777777] truncate">{item.city}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          setStreamQuery(item.city);
                          searchStreams(item.ytQuery);
                        }}
                        className="px-2.5 py-1 rounded bg-[#7C3AED]/15 hover:bg-[#7C3AED] text-[#A78BFA] hover:text-white border border-[#7C3AED]/30 text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        Putar Live
                      </button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded bg-[#121212] hover:bg-[#242424] text-[#888888] hover:text-white border border-[#262626]"
                        title={`Buka portal resmi ${item.name}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
