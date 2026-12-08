import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Share2,
  MapPin,
  Users,
  Globe,
  Calendar,
  BookOpen,
  ExternalLink,
  CheckCircle2,
  XCircle,
  BookmarkPlus,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Loader2,
  AlertCircle,
  Trash2,
  FileCode2,
} from 'lucide-react';
import { fetchApiJson } from '../utils/api';
import { addHistory } from '../utils/history';

declare global {
  interface Window {
    vis?: {
      Network: new (
        container: HTMLElement,
        data: { nodes: any[]; edges: any[] },
        options: Record<string, any>
      ) => any;
      DataSet?: new (items?: any[]) => any;
    };
  }
}

interface PlatformResult {
  name: string;
  url: string;
  found: boolean;
  details: string;
  avatar?: string | null;
}

interface PeopleGraphResponse {
  username: string;
  searchedAt: string;
  profile: {
    username: string;
    name: string;
    avatarUrl: string | null;
    bio: string | null;
    location: string | null;
    followers: number | null;
    following: number | null;
    publicRepos: number | null;
    blog: string | null;
    company: string | null;
    createdAt: string | null;
    githubFound: boolean;
    gitlabFound: boolean;
    githubUrl: string | null;
  };
  foundCount: number;
  totalChecked: number;
  platforms: PlatformResult[];
}

interface SavedCaseItem {
  id: number;
  username: string;
  name: string;
  foundCount: number;
  totalChecked: number;
  location: string | null;
  blog: string | null;
  savedAt: string;
  snapshot: PeopleGraphResponse;
}

interface GraphNodeDetail {
  id: string;
  kind: string;
  label: string;
  detail: string;
  url?: string | null;
  color: string;
}

const CASES_KEY = 'baraosint_people_cases';

let visLoaderPromise: Promise<void> | null = null;

function loadVisNetworkFromCdn(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.vis?.Network) return Promise.resolve();
  if (visLoaderPromise) return visLoaderPromise;

  const tryUrl = (url: string) =>
    new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => {
        if (window.vis?.Network) resolve();
        else reject(new Error('vis-network global tidak tersedia'));
      };
      script.onerror = () => reject(new Error(`Gagal memuat ${url}`));
      document.head.appendChild(script);
    });

  visLoaderPromise = tryUrl(
    'https://cdn.jsdelivr.net/npm/vis-network@9.1.9/standalone/umd/vis-network.min.js'
  ).catch(() =>
    tryUrl('https://unpkg.com/vis-network@9.1.9/standalone/umd/vis-network.min.js')
  );

  return visLoaderPromise;
}

function getSafeExternalHref(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.toString();
  } catch {
    // ignore
  }
  return null;
}

function loadSavedCases(): SavedCaseItem[] {
  try {
    const raw = localStorage.getItem(CASES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export const PeopleSearchPage: React.FC = () => {
  const [usernameInput, setUsernameInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PeopleGraphResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNodeDetail | null>(null);
  const [visReady, setVisReady] = useState<boolean>(Boolean(typeof window !== 'undefined' && window.vis?.Network));
  const [visError, setVisError] = useState<string | null>(null);
  const [caseStatus, setCaseStatus] = useState<string | null>(null);
  const [savedCases, setSavedCases] = useState<SavedCaseItem[]>(() => loadSavedCases());

  const graphContainerRef = useRef<HTMLDivElement | null>(null);
  const networkRef = useRef<any>(null);

  useEffect(() => {
    let active = true;
    loadVisNetworkFromCdn()
      .then(() => {
        if (active) setVisReady(true);
      })
      .catch((err) => {
        if (active) setVisError(err?.message || 'Gagal memuat library vis-network dari CDN');
      });
    return () => {
      active = false;
    };
  }, []);

  // Build interactive vis-network graph whenever result or visReady updates
  useEffect(() => {
    if (!result || !visReady || !graphContainerRef.current || !window.vis?.Network) return;

    if (networkRef.current) {
      networkRef.current.destroy();
      networkRef.current = null;
    }

    const nodeMetaMap = new Map<string, GraphNodeDetail>();
    const rawNodes: any[] = [];
    const rawEdges: any[] = [];

    const targetDetail: GraphNodeDetail = {
      id: 'target',
      kind: 'Target Utama',
      label: result.username,
      detail: `${result.profile.name} • ${result.foundCount}/${result.totalChecked} akun ditemukan`,
      url: result.profile.githubUrl,
      color: '#EF4444',
    };
    nodeMetaMap.set('target', targetDetail);
    rawNodes.push({
      id: 'target',
      label: result.username,
      shape: 'dot',
      size: 28,
      color: {
        background: '#EF4444',
        border: '#FCA5A5',
        highlight: { background: '#DC2626', border: '#FFFFFF' },
      },
      font: { color: '#FFFFFF', size: 14, bold: true, face: 'Inter, sans-serif' },
    });

    for (const p of result.platforms) {
      if (!p.found) continue;
      const nodeId = `plat-${p.name}`;
      nodeMetaMap.set(nodeId, {
        id: nodeId,
        kind: 'Akun Ditemukan',
        label: p.name,
        detail: p.details,
        url: p.url,
        color: '#10B981',
      });
      rawNodes.push({
        id: nodeId,
        label: p.name,
        shape: 'dot',
        size: 18,
        color: {
          background: '#10B981',
          border: '#6EE7B7',
          highlight: { background: '#059669', border: '#FFFFFF' },
        },
        font: { color: '#E5E5E5', size: 12, face: 'Inter, sans-serif' },
      });
      rawEdges.push({
        from: 'target',
        to: nodeId,
        label: 'punya akun',
        color: { color: '#3F3F46', highlight: '#22D3EE' },
        font: { color: '#9CA3AF', size: 10, strokeWidth: 0, align: 'middle' },
        arrows: { to: { enabled: true, scaleFactor: 0.55 } },
      });
    }

    if (result.profile.location) {
      nodeMetaMap.set('loc', {
        id: 'loc',
        kind: 'Lokasi',
        label: result.profile.location,
        detail: 'Lokasi publik dari profil GitHub / Dev.to',
        color: '#3B82F6',
      });
      rawNodes.push({
        id: 'loc',
        label: result.profile.location,
        shape: 'diamond',
        size: 19,
        color: {
          background: '#3B82F6',
          border: '#93C5FD',
          highlight: { background: '#2563EB', border: '#FFFFFF' },
        },
        font: { color: '#DBEAFE', size: 12, face: 'Inter, sans-serif' },
      });
      rawEdges.push({
        from: 'target',
        to: 'loc',
        label: 'lokasi di',
        color: { color: '#3B82F6', highlight: '#60A5FA' },
        font: { color: '#93C5FD', size: 10, strokeWidth: 0, align: 'middle' },
        dashes: true,
        arrows: { to: { enabled: true, scaleFactor: 0.55 } },
      });
    }

    if (result.profile.blog) {
      let hostLabel = result.profile.blog;
      try {
        hostLabel = new URL(result.profile.blog).hostname;
      } catch {
        // keep raw
      }
      nodeMetaMap.set('web', {
        id: 'web',
        kind: 'Website / Blog',
        label: hostLabel,
        detail: result.profile.blog,
        url: result.profile.blog,
        color: '#06B6D4',
      });
      rawNodes.push({
        id: 'web',
        label: hostLabel,
        shape: 'square',
        size: 16,
        color: {
          background: '#06B6D4',
          border: '#67E8F9',
          highlight: { background: '#0891B2', border: '#FFFFFF' },
        },
        font: { color: '#CFFAFE', size: 12, face: 'Inter, sans-serif' },
      });
      rawEdges.push({
        from: 'target',
        to: 'web',
        label: 'website',
        color: { color: '#06B6D4', highlight: '#22D3EE' },
        font: { color: '#67E8F9', size: 10, strokeWidth: 0, align: 'middle' },
        dashes: true,
        arrows: { to: { enabled: true, scaleFactor: 0.55 } },
      });
    }

    const network = new window.vis.Network(
      graphContainerRef.current,
      { nodes: rawNodes, edges: rawEdges },
      {
        autoResize: true,
        physics: {
          enabled: true,
          barnesHut: {
            gravitationalConstant: -3600,
            centralGravity: 0.3,
            springLength: 135,
            springConstant: 0.04,
          },
          stabilization: { iterations: 120 },
        },
        interaction: {
          dragNodes: true,
          dragView: true,
          zoomView: true,
          hover: true,
          navigationButtons: false,
        },
      }
    );

    network.on('click', (params: any) => {
      if (params?.nodes?.length) {
        const clickedId = String(params.nodes[0]);
        const meta = nodeMetaMap.get(clickedId);
        if (meta) setSelectedNode(meta);
      }
    });

    setSelectedNode(targetDetail);
    networkRef.current = network;

    return () => {
      if (networkRef.current) {
        networkRef.current.destroy();
        networkRef.current = null;
      }
    };
  }, [result, visReady]);

  const handleTrack = async (overrideUsername?: string) => {
    const target = (overrideUsername ?? usernameInput).trim();
    if (!target) return;
    if (overrideUsername) setUsernameInput(overrideUsername);

    setLoading(true);
    setError(null);
    setCaseStatus(null);
    setSelectedNode(null);

    try {
      const data = await fetchApiJson<PeopleGraphResponse>(
        `/api/osint/people-graph?target=${encodeURIComponent(target)}`
      );
      setResult(data);
      addHistory(target, 'People Search & Graph', `${data.foundCount}/${data.totalChecked} AKUN`);
    } catch (e: any) {
      setError(e?.message || 'Gagal melacak target username');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCase = () => {
    if (!result) return;
    const newCase: SavedCaseItem = {
      id: Date.now(),
      username: result.username,
      name: result.profile.name,
      foundCount: result.foundCount,
      totalChecked: result.totalChecked,
      location: result.profile.location,
      blog: result.profile.blog,
      savedAt: new Date().toLocaleString('id-ID'),
      snapshot: result,
    };
    const updated = [newCase, ...savedCases.filter((c) => c.username !== result.username)].slice(0, 20);
    setSavedCases(updated);
    localStorage.setItem(CASES_KEY, JSON.stringify(updated));
    addHistory(result.username, 'Case Disimpan', `${result.foundCount} NODE SOSIAL`);
    setCaseStatus(`Case "${result.username}" berhasil disimpan (${updated.length} case aktif).`);
  };

  const handleDeleteCase = (id: number) => {
    const updated = savedCases.filter((c) => c.id !== id);
    setSavedCases(updated);
    localStorage.setItem(CASES_KEY, JSON.stringify(updated));
  };

  const handleExportJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `people-graph-${result.username}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const zoomGraph = (factor: number) => {
    if (!networkRef.current) return;
    const currentScale = networkRef.current.getScale();
    networkRef.current.moveTo({ scale: Math.max(0.25, Math.min(3, currentScale * factor)) });
  };

  const fitGraph = () => {
    if (!networkRef.current) return;
    networkRef.current.fit({ animation: true });
  };

  const safeBlogHref = getSafeExternalHref(result?.profile.blog);
  const safeSelectedUrl = getSafeExternalHref(selectedNode?.url);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#262626] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">
              RECON • SOCIAL GRAPH
            </span>
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <h1 className="text-xl font-bold text-white tracking-tight">People Search & Social Graph</h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#161616] text-[#22D3EE] border border-[#22D3EE]/30">
              10 PLATFORM + VIS-NETWORK
            </span>
          </div>
          <p className="text-xs text-[#888888] mt-1">
            Pelacakan username paralel lintas 10 platform publik, ekstraksi profil GitHub/GitLab, dan pemetaan graf relasi interaktif.
          </p>
        </div>

        <a
          href="/people-search-graph.html"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] text-xs text-[#CCCCCC] transition-colors self-start md:self-auto"
        >
          <FileCode2 className="w-3.5 h-3.5 text-[#22D3EE]" />
          <span>Versi HTML Tunggal</span>
          <ExternalLink className="w-3 h-3 text-[#777777]" />
        </a>
      </div>

      {/* Input Search Box */}
      <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#666666] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleTrack()}
              placeholder="bara.reseller"
              className="w-full bg-[#0E0E0E] border border-[#262626] focus:border-[#7C3AED] rounded-lg pl-10 pr-4 py-2.5 text-sm text-white font-mono placeholder-[#555555] outline-none transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={() => handleTrack()}
            disabled={loading || !usernameInput.trim()}
            className="px-6 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            <span>{loading ? 'Melacak...' : 'Lacak'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#777777]">
          <span>Contoh target:</span>
          {['bara.reseller', 'octocat', 'torvalds', 'sindresorhus'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => handleTrack(sample)}
              className="px-2 py-0.5 rounded bg-[#111111] hover:bg-[#1E1E1E] border border-[#262626] text-[#A78BFA] font-mono cursor-pointer transition-colors"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Results: 2 Columns */}
      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Kolom Kiri: Kartu Profil + 10 Platform */}
            <div className="lg:col-span-5 bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-5">
              <div className="flex items-start gap-4 pb-4 border-b border-[#262626]">
                {result.profile.avatarUrl ? (
                  <img
                    src={result.profile.avatarUrl}
                    alt={result.profile.name}
                    className="w-16 h-16 rounded-xl border border-[#7C3AED]/60 object-cover bg-[#0F0F0F] shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-[#201638] border border-[#7C3AED]/60 flex items-center justify-center text-xl font-bold text-[#A78BFA] shrink-0 uppercase">
                    {result.username.slice(0, 2)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-white truncate">{result.profile.name}</h2>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#7C3AED]/15 text-[#C4B5FD] border border-[#7C3AED]/40 shrink-0">
                      {result.foundCount}/{result.totalChecked} AKUN
                    </span>
                  </div>
                  <div className="text-xs font-mono text-[#22D3EE] mt-0.5">@{result.username}</div>
                  <p className="text-xs text-[#AAAAAA] mt-2 leading-relaxed">
                    {result.profile.bio || 'Bio tidak tersedia pada profil publik GitHub / Dev.to.'}
                  </p>
                </div>
              </div>

              {/* Detail Metadata Profil */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded-lg bg-[#111111] border border-[#242424]">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#777777] uppercase">
                    <MapPin className="w-3 h-3 text-[#3B82F6]" />
                    <span>Lokasi</span>
                  </div>
                  <div className="text-white font-medium mt-1 truncate">
                    {result.profile.location || 'Tidak dicantumkan'}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[#111111] border border-[#242424]">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#777777] uppercase">
                    <Users className="w-3 h-3 text-[#10B981]" />
                    <span>Followers</span>
                  </div>
                  <div className="text-white font-mono font-bold mt-1">
                    {result.profile.followers !== null
                      ? result.profile.followers.toLocaleString('id-ID')
                      : '—'}
                    {result.profile.publicRepos !== null && (
                      <span className="text-[10px] text-[#777777] font-normal ml-1.5">
                        ({result.profile.publicRepos} repo)
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[#111111] border border-[#242424]">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#777777] uppercase">
                    <Globe className="w-3 h-3 text-[#22D3EE]" />
                    <span>Blog / Website</span>
                  </div>
                  <div className="mt-1 truncate">
                    {safeBlogHref ? (
                      <a
                        href={safeBlogHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#22D3EE] hover:underline font-mono text-[11px]"
                      >
                        {safeBlogHref.replace(/^https?:\/\//, '')}
                      </a>
                    ) : (
                      <span className="text-[#666666]">Tidak ada</span>
                    )}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[#111111] border border-[#242424]">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#777777] uppercase">
                    <Calendar className="w-3 h-3 text-[#A78BFA]" />
                    <span>Akun Dibuat</span>
                  </div>
                  <div className="text-white font-mono text-[11px] mt-1">
                    {result.profile.createdAt
                      ? new Date(result.profile.createdAt).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '—'}
                  </div>
                </div>
              </div>

              {/* 10 Platforms Breakdown */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#7C3AED]" />
                    Status 10 Platform Publik
                  </span>
                  <span className="text-[10px] font-mono text-[#777777]">PARALEL LIVE</span>
                </div>

                <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                  {result.platforms.map((p) => {
                    const href = getSafeExternalHref(p.url);
                    return (
                      <div
                        key={p.name}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${
                          p.found
                            ? 'bg-[#10B981]/5 border-[#10B981]/30'
                            : 'bg-[#111111] border-[#222222] opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {p.found ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-[#555555] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">{p.name}</div>
                            <div className="text-[10px] text-[#888888] truncate">{p.details}</div>
                          </div>
                        </div>

                        {p.found && href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-mono text-[#22D3EE] hover:underline flex items-center gap-1 shrink-0"
                          >
                            <span>Buka</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-[10px] font-mono text-[#555555] shrink-0">N/A</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Visualisasi Social Graph Interaktif (vis-network CDN) */}
            <div className="lg:col-span-7 bg-[#161616] border border-[#262626] rounded-xl p-4 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#262626]">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[#22D3EE]" />
                  <h3 className="text-sm font-semibold text-white">Social Graph Relasi Target</h3>
                </div>

                <div className="flex items-center gap-1 bg-[#101010] border border-[#262626] rounded p-1">
                  <button
                    type="button"
                    onClick={() => zoomGraph(1.25)}
                    title="Zoom In"
                    className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => zoomGraph(0.8)}
                    title="Zoom Out"
                    className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={fitGraph}
                    title="Fit Graph"
                    className="p-1 rounded text-[#A0A0A0] hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Graph Canvas */}
              <div className="relative mt-3 h-[390px] bg-[#0B0B0D] border border-[#262626] rounded-lg overflow-hidden">
                {!visReady && !visError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-[#888888]">
                    <Loader2 className="w-5 h-5 animate-spin text-[#7C3AED]" />
                    <span>Memuat vis-network dari CDN...</span>
                  </div>
                )}
                {visError && (
                  <div className="absolute inset-0 flex items-center justify-center p-4 text-xs text-red-400 text-center">
                    {visError}
                  </div>
                )}
                <div ref={graphContainerRef} className="w-full h-full" />

                {/* Graph Legend */}
                <div className="absolute top-2.5 left-2.5 pointer-events-none bg-[#121215]/90 border border-[#262626] rounded px-2.5 py-1.5 flex flex-wrap items-center gap-3 text-[10px] font-mono text-[#AAAAAA]">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#EF4444]" /> Target
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#10B981]" /> Akun
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#3B82F6]" /> Lokasi
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#06B6D4]" /> Website
                  </span>
                </div>
              </div>

              {/* Clicked Node Detail Bar */}
              <div className="mt-3 p-3 rounded-lg bg-[#0F0F0F] border border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                {selectedNode ? (
                  <>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: selectedNode.color }}
                        />
                        <span className="text-[10px] font-mono uppercase text-[#888888]">
                          {selectedNode.kind}
                        </span>
                        <span className="text-xs font-bold text-white truncate">{selectedNode.label}</span>
                      </div>
                      <p className="text-[11px] text-[#999999] mt-0.5 truncate">{selectedNode.detail}</p>
                    </div>
                    {safeSelectedUrl && (
                      <a
                        href={safeSelectedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded bg-[#18181B] hover:bg-[#242429] border border-[#2E2E35] text-[11px] font-mono text-[#22D3EE] flex items-center gap-1 shrink-0 self-start sm:self-auto"
                      >
                        <span>Buka Tautan</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-[#777777]">
                    Klik node pada graph untuk melihat detail akun, lokasi, atau website.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons Below Result: Simpan ke Case & Export JSON */}
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#888888]">
              {caseStatus ? (
                <span className="text-emerald-400 font-medium">{caseStatus}</span>
              ) : (
                <span>
                  Simpan investigasi <span className="font-mono text-white">@{result.username}</span> ke Case atau ekspor hasil mentah ke JSON.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSaveCase}
                className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Simpan ke Case</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#1E1E1E] border border-[#22D3EE]/50 text-[#22D3EE] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!result && !loading && (
        <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center space-y-2">
          <Share2 className="w-8 h-8 text-[#7C3AED] mx-auto" />
          <div className="text-sm font-semibold text-white">Siap Melacak Jejak Sosial Target</div>
          <p className="text-xs text-[#777777] max-w-md mx-auto">
            Masukkan username target di atas lalu klik <span className="text-white font-semibold">Lacak</span> untuk memeriksa 10 platform secara paralel dan membangun Social Graph interaktif.
          </p>
        </div>
      )}

      {/* Saved Cases List */}
      {savedCases.length > 0 && (
        <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#262626] pb-2.5">
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
              Case Tersimpan ({savedCases.length})
            </h3>
            <span className="text-[10px] font-mono text-[#777777]">Klik untuk muat ulang graph</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {savedCases.map((c) => (
              <div
                key={c.id}
                className="p-3 rounded-lg bg-[#111111] border border-[#242424] hover:border-[#7C3AED]/50 flex items-center justify-between gap-2 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    setUsernameInput(c.username);
                    setResult(c.snapshot);
                    setCaseStatus(null);
                  }}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="text-xs font-bold text-white font-mono truncate">@{c.username}</div>
                  <div className="text-[10px] text-[#888888] truncate">
                    {c.foundCount}/{c.totalChecked} akun • {c.savedAt}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCase(c.id)}
                  title="Hapus Case"
                  className="p-1.5 rounded text-[#666666] hover:text-red-400 hover:bg-[#1A1A1A] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
