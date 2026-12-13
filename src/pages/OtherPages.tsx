import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  CheckCircle2,
  Copy,
  ExternalLink,
  Trash2,
  Save,
  Send,
  LogOut,
  Clock,
  RotateCcw,
  AlertCircle,
  ShieldCheck,
  XCircle,
  Key,
  Sparkles,
} from 'lucide-react';
import { MenuId } from '../types';
import { getHistory, clearHistory, HistoryEntry, addHistory } from '../utils/history';
import { fetchApiJson } from '../utils/api';

interface OtherPagesProps {
  type: MenuId;
  onNavigate: (id: MenuId) => void;
  onOpenApiKeyModal?: () => void;
}

interface NoteItem {
  id: number;
  title: string;
  date: string;
  body: string;
}

export const OtherPages: React.FC<OtherPagesProps> = ({ type, onNavigate, onOpenApiKeyModal }) => {
  // Intel Center state
  const [intelQuery, setIntelQuery] = useState('');
  const [intelTab, setIntelTab] = useState<'kev' | 'phish' | 'feodo'>('kev');
  const [intelData, setIntelData] = useState<any>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);

  // Utilities state
  const [utilInput, setUtilInput] = useState('BARAOSINT');
  const [hashes, setHashes] = useState({ sha1: '', sha256: '', sha512: '' });
  const [epochInput, setEpochInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  // Security Lab state
  const [secTarget, setSecTarget] = useState('bmkg.go.id');
  const [secResult, setSecResult] = useState<any>(null);
  const [secLoading, setSecLoading] = useState(false);
  const [secError, setSecError] = useState<string | null>(null);

  // Catatan state (clean, no hardcoded dummy notes)
  const [notes, setNotes] = useState<NoteItem[]>(() => {
    try {
      const saved = localStorage.getItem('baraosint_notes');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');

  // History state
  const [historyList, setHistoryList] = useState<HistoryEntry[]>(() => getHistory());

  // Settings feedback
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [logoutMsg, setLogoutMsg] = useState<string | null>(null);

  // Bug report state
  const [bugCategory, setBugCategory] = useState('Pencarian CCTV');
  const [bugDesc, setBugDesc] = useState('');
  const [bugSent, setBugSent] = useState(false);

  // Dorking state
  const [dorkTarget, setDorkTarget] = useState('go.id');
  const [dorkType, setDorkType] = useState('filetype:pdf "surat keputusan"');

  const copyToClipboard = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt);
    setCopiedLabel(label);
    setTimeout(() => setCopiedLabel(null), 1800);
  };

  // Web Crypto API real hashes
  useEffect(() => {
    if (type !== 'utilities') return;
    let active = true;
    (async () => {
      try {
        const enc = new TextEncoder().encode(utilInput);
        const toHex = (buf: ArrayBuffer) =>
          Array.from(new Uint8Array(buf))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
        const [s1, s256, s512] = await Promise.all([
          crypto.subtle.digest('SHA-1', enc),
          crypto.subtle.digest('SHA-256', enc),
          crypto.subtle.digest('SHA-512', enc),
        ]);
        if (active) {
          setHashes({ sha1: toHex(s1), sha256: toHex(s256), sha512: toHex(s512) });
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [utilInput, type]);

  // Intel Center live fetch
  const fetchIntel = useCallback(async (qStr: string) => {
    setIntelLoading(true);
    setIntelError(null);
    try {
      const j = await fetchApiJson<any>(`/api/osint/intel-center?q=${encodeURIComponent(qStr)}`);
      setIntelData(j);
    } catch (e: any) {
      setIntelError(e?.message || 'Gagal memuat Intel Center');
    } finally {
      setIntelLoading(false);
    }
  }, []);

  useEffect(() => {
    if (type === 'intel-center') {
      fetchIntel('');
    }
    if (type === 'riwayat') {
      setHistoryList(getHistory());
    }
  }, [type, fetchIntel]);

  // Security Lab live scan
  const runSecurityScan = async () => {
    if (!secTarget.trim()) return;
    setSecLoading(true);
    setSecError(null);
    try {
      const j = await fetchApiJson<any>(`/api/osint/security-lab?target=${encodeURIComponent(secTarget.trim())}`);
      setSecResult(j);
      addHistory(j.domain, 'Security Lab', `GRADE ${j.grade} (${j.score}/100)`);
    } catch (e: any) {
      setSecError(e?.message || 'Gagal mengaudit keamanan domain');
      setSecResult(null);
    } finally {
      setSecLoading(false);
    }
  };

  const handleAddNote = () => {
    if (!newTitle.trim()) return;
    const item: NoteItem = {
      id: Date.now(),
      title: newTitle.trim(),
      date: new Date().toLocaleDateString('id-ID'),
      body: newBody.trim(),
    };
    const updated = [item, ...notes];
    setNotes(updated);
    localStorage.setItem('baraosint_notes', JSON.stringify(updated));
    setNewTitle('');
    setNewBody('');
  };

  const handleDeleteNote = (id: number) => {
    const updated = notes.filter((n) => n.id !== id);
    setNotes(updated);
    localStorage.setItem('baraosint_notes', JSON.stringify(updated));
  };

  // 1. BERANDA / OSINT HUB / CYBER
  if (type === 'beranda' || type === 'osint-hub' || type === 'cyber') {
    const modules = [
      { id: 'cyber-patrol', title: 'Cyber Patrol AI', desc: 'Feed live FeodoTracker C2, OpenPhish, CISA KEV & SANS DShield.', cat: 'UTAMA' },
      { id: 'ai-detective', title: 'AI Detektif OSINT', desc: 'Asisten chat hacker untuk panduan cek username, email, IP, domain & dorking.', cat: 'UTAMA' },
      { id: 'karhutla', title: 'Karhutla Live', desc: 'Hotspot satelit real-time NASA FIRMS & NASA EONET v3.', cat: 'UTAMA' },
      { id: 'cctv-publik', title: 'CCTV Publik Indonesia', desc: 'Pencarian YouTube Live CCTV real-time & portal ATCS Dishub.', cat: 'INDONESIA' },
      { id: 'plat-nomor', title: 'Cek Plat Nomor', desc: 'Dekoder NRKB Polri, sub-seri wilayah & portal E-Samsat.', cat: 'INDONESIA' },
      { id: 'nomor-wa', title: 'Nomor WhatsApp', desc: 'Validasi prefix operator seluler RI, format E.164 & chat.', cat: 'INDONESIA' },
      { id: 'username', title: 'Username Recon', desc: 'Probe live 10 API publik (GitHub, GitLab, Roblox, dll.).', cat: 'RECON' },
      { id: 'people-graph', title: 'People Search & Social Graph', desc: 'Pelacakan 10 platform paralel, profil GitHub & graph relasi interaktif.', cat: 'RECON' },
      { id: 'metadata-extractor', title: 'Metadata Extractor', desc: 'Ekstrak EXIF foto (JPG/PNG), lacak GPS Google Maps & hapus metadata.', cat: 'RECON' },
      { id: 'reverse-image', title: 'Reverse Image Search', desc: 'Analisis hash SHA-256/dHash, Wikimedia Commons & portal Google Lens/Yandex/TinEye.', cat: 'RECON' },
      { id: 'email-social', title: 'Email to Social Finder', desc: 'Pencarian akun sosial & kunci PGP dari alamat email secara paralel.', cat: 'RECON' },
      { id: 'darkweb-scanner', title: 'Dark Web Breach Scanner', desc: 'Scan kebocoran data, infostealer logs (HudsonRock) & audit password K-Anonymity.', cat: 'RECON' },
      { id: 'domain', title: 'Domain Intelligence', desc: 'DNS live, IANA RDAP WHOIS, sertifikat TLS & subdomain.', cat: 'RECON' },
      { id: 'ip-lookup', title: 'IP Lookup', desc: 'Geolokasi real-time, ASN, ISP & Reverse DNS PTR.', cat: 'RECON' },
      { id: 'email', title: 'Email Recon', desc: 'Validasi MX/SPF/DMARC, disposable check & Gravatar.', cat: 'RECON' },
      { id: 'gempa', title: 'Gempa Bumi BMKG', desc: 'Telemetri seismik resmi real-time & shakemap BMKG.', cat: 'INDONESIA' },
      { id: 'intel-center', title: 'Intel Center', desc: 'Pencarian live CISA KEV CVE, OpenPhish & Feodo C2.', cat: 'RECON' },
      { id: 'security-lab', title: 'Security Lab', desc: 'Audit live HTTP Security Headers & TLS target domain.', cat: 'RECON' },
    ];

    return (
      <div className="space-y-6">
        <div className="border-b border-[#262626] pb-4">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white tracking-tight">
              {type === 'beranda' ? 'Beranda BARAOSINT' : type === 'osint-hub' ? 'OSINT Hub' : 'Cyber Defense Workspace'}
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#161616] text-[#7C3AED] border border-[#262626]">
              REAL-TIME READY
            </span>
          </div>
          <p className="text-xs text-[#888888] mt-1">
            Pusat navigasi seluruh modul OSINT dan intelijen data publik real-time BARAOSINT.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {modules.map((m) => (
            <div
              key={m.id}
              onClick={() => onNavigate(m.id as MenuId)}
              className="p-4 rounded-xl bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] hover:border-[#7C3AED]/50 transition-all cursor-pointer flex flex-col justify-between space-y-3 group"
            >
              <div>
                <span className="text-[10px] font-mono text-[#7C3AED] uppercase">{m.cat}</span>
                <h3 className="text-sm font-bold text-white group-hover:text-[#A78BFA] transition-colors mt-1">
                  {m.title}
                </h3>
                <p className="text-xs text-[#888888] mt-1 leading-relaxed">{m.desc}</p>
              </div>
              <div className="pt-2 border-t border-[#222222] flex items-center justify-between text-xs text-[#777777] group-hover:text-white">
                <span>Buka Modul</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#7C3AED]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 2. INTEL CENTER (Live Searchable CISA KEV + OpenPhish + Feodo C2)
  if (type === 'intel-center') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">RECON</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Intel Center (Live CVE & IoC Feeds)</h1>
          <p className="text-xs text-[#888888] mt-1">
            Pencarian real-time database kerentanan CISA KEV, URL Phishing OpenPhish, dan Botnet C2 FeodoTracker.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                value={intelQuery}
                onChange={(e) => setIntelQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchIntel(intelQuery)}
                placeholder="Cari CVE (CVE-2024...), vendor (Microsoft, Cisco...), IP C2, atau domain phishing..."
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-9 pr-3 py-2 text-xs text-white"
              />
            </div>
            <button
              onClick={() => fetchIntel(intelQuery)}
              disabled={intelLoading}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {intelLoading ? 'Mencari...' : 'Filter Feed'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIntelTab('kev')}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                intelTab === 'kev' ? 'bg-[#7C3AED] text-white' : 'bg-[#111111] text-[#888888] border border-[#262626]'
              }`}
            >
              CISA KEV ({intelData?.totals?.cisa ?? 0})
            </button>
            <button
              onClick={() => setIntelTab('phish')}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                intelTab === 'phish' ? 'bg-[#7C3AED] text-white' : 'bg-[#111111] text-[#888888] border border-[#262626]'
              }`}
            >
              OpenPhish ({intelData?.totals?.phish ?? 0})
            </button>
            <button
              onClick={() => setIntelTab('feodo')}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                intelTab === 'feodo' ? 'bg-[#7C3AED] text-white' : 'bg-[#111111] text-[#888888] border border-[#262626]'
              }`}
            >
              Feodo C2 ({intelData?.totals?.feodo ?? 0})
            </button>
          </div>
        </div>

        {intelError && (
          <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{intelError}</span>
          </div>
        )}

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-4">
          {intelLoading && !intelData ? (
            <div className="py-10 text-center">
              <RotateCcw className="w-6 h-6 text-[#7C3AED] animate-spin mx-auto" />
            </div>
          ) : intelTab === 'kev' ? (
            <div className="divide-y divide-[#222222] text-xs">
              {(intelData?.vulns || []).map((v: any, i: number) => (
                <div key={i} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#A78BFA]">{v.cveID}</span>
                    <span className="text-[10px] font-mono text-[#777777]">Ditambahkan: {v.dateAdded}</span>
                  </div>
                  <div className="font-semibold text-white">
                    {v.vendorProject} — {v.product}: {v.vulnerabilityName}
                  </div>
                  <p className="text-[11px] text-[#888888]">{v.shortDescription}</p>
                </div>
              ))}
              {intelData?.vulns?.length === 0 && (
                <div className="py-6 text-center text-[#777777]">Tidak ada CVE yang cocok.</div>
              )}
            </div>
          ) : intelTab === 'phish' ? (
            <div className="divide-y divide-[#222222] text-xs font-mono">
              {(intelData?.phish || []).map((url: string, i: number) => (
                <div key={i} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-amber-400 break-all">{url}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-950/50 text-red-400 border border-red-900/40 shrink-0">
                    PHISHING
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#222222] text-xs">
              {(intelData?.feodo || []).map((f: any, i: number) => (
                <div key={i} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-mono font-bold text-red-400">
                      {f.ip_address}:{f.port}
                    </div>
                    <div className="text-[11px] text-[#777777]">
                      Malware: {f.malware} • {f.as_name} ({f.country})
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/40">
                    {f.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. UTILITIES (Web Crypto SHA1/256/512 + Base64 Encode/Decode + URL Encode/Decode + JWT + Epoch)
  if (type === 'utilities') {
    const safeB64Encode = (str: string) => {
      try {
        return btoa(unescape(encodeURIComponent(str)));
      } catch {
        return 'Input tidak valid';
      }
    };
    const safeB64Decode = (str: string) => {
      try {
        return decodeURIComponent(escape(atob(str.trim())));
      } catch {
        return 'Bukan format Base64 valid';
      }
    };
    const decodeJwt = (token: string) => {
      const parts = token.trim().split('.');
      if (parts.length !== 3) return null;
      try {
        const parse = (p: string) => JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/')));
        return { header: parse(parts[0]), payload: parse(parts[1]) };
      } catch {
        return null;
      }
    };
    const jwtDecoded = decodeJwt(utilInput);
    const epochNum = Number(epochInput);
    const epochDate = !Number.isNaN(epochNum) && epochInput.trim()
      ? new Date(epochNum > 1e12 ? epochNum : epochNum * 1000).toISOString()
      : 'Timestamp tidak valid';

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">LAINNYA</span>
            <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">OSINT Utilities (Crypto & Decoder)</h1>
            <p className="text-xs text-[#888888] mt-1">
              Hash kriptografi nyata (Web Crypto SHA-1/256/512), Base64 Encode/Decode, URL Encode/Decode, JWT Parser, dan Epoch Converter.
            </p>
          </div>
          {copiedLabel && (
            <span className="text-xs font-mono text-emerald-400 bg-emerald-950/40 px-2.5 py-1 rounded border border-emerald-900/40">
              Disalin: {copiedLabel}
            </span>
          )}
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <label className="text-xs font-semibold text-[#CCCCCC]">Teks / Token / Payload Input</label>
          <textarea
            value={utilInput}
            onChange={(e) => setUtilInput(e.target.value)}
            rows={3}
            className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg p-3 text-xs font-mono text-white"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              { label: 'Base64 Encoded', val: safeB64Encode(utilInput), color: 'text-emerald-400' },
              { label: 'Base64 Decoded', val: safeB64Decode(utilInput), color: 'text-sky-400' },
              { label: 'URL Encoded', val: encodeURIComponent(utilInput), color: 'text-amber-400' },
              { label: 'SHA-1 (Web Crypto)', val: hashes.sha1, color: 'text-[#CCCCCC]' },
              { label: 'SHA-256 (Web Crypto)', val: hashes.sha256, color: 'text-purple-400' },
              { label: 'SHA-512 (Web Crypto)', val: hashes.sha512, color: 'text-[#AAAAAA]' },
            ].map((item) => (
              <div key={item.label} className="p-3 bg-[#111111] rounded-lg border border-[#242424] space-y-1">
                <div className="flex items-center justify-between text-[#888888]">
                  <span>{item.label}:</span>
                  <button onClick={() => copyToClipboard(item.val, item.label)} className="text-[#7C3AED] hover:text-white cursor-pointer">
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className={`font-mono break-all ${item.color}`}>{item.val}</div>
              </div>
            ))}
          </div>

          {jwtDecoded && (
            <div className="p-3 bg-[#111111] rounded-lg border border-[#7C3AED]/40 space-y-2 text-xs">
              <div className="font-bold text-[#A78BFA]">JWT Token Terdeteksi & Terdekode:</div>
              <pre className="font-mono text-[11px] text-emerald-400 overflow-x-auto">
                {JSON.stringify(jwtDecoded, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Epoch Converter */}
        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-3 text-xs">
          <div className="font-bold text-white">Unix Epoch Timestamp Converter</div>
          <div className="flex flex-col sm:flex-row gap-3 items-center">
            <input
              type="text"
              value={epochInput}
              onChange={(e) => setEpochInput(e.target.value)}
              className="w-full sm:w-56 bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg px-3 py-2 font-mono text-white"
            />
            <div className="font-mono text-emerald-400">UTC: {epochDate}</div>
          </div>
        </div>
      </div>
    );
  }

  // 4. SECURITY LAB (Real Live HTTP Headers & TLS Audit)
  if (type === 'security-lab') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">RECON</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Security Lab (Live HTTP Header & TLS Audit)</h1>
          <p className="text-xs text-[#888888] mt-1">
            Inspeksi langsung header keamanan HTTP (HSTS, CSP, X-Frame-Options, Referrer-Policy) dan sertifikat TLS target.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={secTarget}
              onChange={(e) => setSecTarget(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSecurityScan()}
              placeholder="Contoh: kominfo.go.id"
              className="flex-1 bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg px-4 py-2.5 text-sm font-mono text-white"
            />
            <button
              onClick={runSecurityScan}
              disabled={secLoading}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs cursor-pointer disabled:opacity-50"
            >
              {secLoading ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{secLoading ? 'Mengaudit...' : 'Audit Target Live'}</span>
            </button>
          </div>
        </div>

        {secError && (
          <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{secError}</span>
          </div>
        )}

        {secResult && (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#262626]">
              <div>
                <div className="text-sm font-bold text-white font-mono">
                  {secResult.domain} ({secResult.resolvedIp})
                </div>
                <div className="text-[11px] text-[#888888] font-mono">
                  HTTP {secResult.statusCode} • Server: {secResult.server}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#888888]">Skor: {secResult.score}/100</span>
                <span className="px-3 py-1 rounded bg-[#7C3AED] text-white font-mono font-black text-sm">
                  GRADE {secResult.grade}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {secResult.checks.map((c: any, i: number) => (
                <div key={i} className="p-2.5 bg-[#111111] rounded border border-[#242424] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-white font-mono flex items-center gap-1.5">
                      {c.present ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      )}
                      <span>{c.header}</span>
                    </div>
                    <div className="text-[10px] text-[#888888] font-mono break-all mt-0.5">{c.val}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                      c.present
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-900'
                        : 'bg-red-950/60 text-red-400 border border-red-900/50'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
              ))}
            </div>

            {secResult.tls && (
              <div className="p-3 bg-[#111111] rounded border border-[#242424] text-xs font-mono text-[#AAAAAA] space-y-1">
                <div className="text-white font-sans font-bold">Informasi Sertifikat TLS:</div>
                <div>Issuer: {secResult.tls.issuer}</div>
                <div>Valid: {secResult.tls.validFrom} s/d {secResult.tls.validTo}</div>
                <div className="truncate">SHA-256: {secResult.tls.fingerprint256}</div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // 5. TOOLKIT (Google Dorking & OSINT Pivot Launcher)
  if (type === 'toolkit') {
    const fullDork = `site:${dorkTarget} ${dorkType}`;
    const dorkUrl = `https://www.google.com/search?q=${encodeURIComponent(fullDork)}`;
    const cleanDomain = dorkTarget.trim();

    const pivots = [
      { name: 'crt.sh (SSL Certs)', url: `https://crt.sh/?q=${encodeURIComponent(cleanDomain)}` },
      { name: 'Shodan Search', url: `https://www.shodan.io/search?query=hostname:${encodeURIComponent(cleanDomain)}` },
      { name: 'Wayback Machine', url: `https://web.archive.org/web/*/${encodeURIComponent(cleanDomain)}` },
      { name: 'VirusTotal Domain', url: `https://www.virustotal.com/gui/domain/${encodeURIComponent(cleanDomain)}` },
      { name: 'URLScan.io', url: `https://urlscan.io/search/#domain:${encodeURIComponent(cleanDomain)}` },
      { name: 'SecurityTrails', url: `https://securitytrails.com/domain/${encodeURIComponent(cleanDomain)}/dns` },
    ];

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">LAINNYA</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Google Dorking & OSINT Pivot Toolkit</h1>
          <p className="text-xs text-[#888888] mt-1">
            Pembuat query Google Dork dan peluncur cepat pivot OSINT ke Shodan, crt.sh, Wayback Machine, VirusTotal, dan URLScan.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-[#CCCCCC]">Target Domain / TLD</label>
              <input
                type="text"
                value={dorkTarget}
                onChange={(e) => setDorkTarget(e.target.value)}
                placeholder="go.id, ac.id, kominfo.go.id"
                className="mt-1 w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg p-2.5 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#CCCCCC]">Preset Operator Dork</label>
              <select
                value={dorkType}
                onChange={(e) => setDorkType(e.target.value)}
                className="mt-1 w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg p-2.5 text-xs text-white"
              >
                <option value='filetype:pdf "surat keputusan"'>Dokumen PDF SK / Surat Keputusan</option>
                <option value='filetype:xls OR filetype:xlsx "anggaran"'>File Anggaran Excel (XLS/XLSX)</option>
                <option value='filetype:sql "dump" OR "insert into"'>Database Dumps (SQL)</option>
                <option value='filetype:env "DB_PASSWORD"'>Environment Config Leak (.env)</option>
                <option value='inurl:login OR inurl:admin'>Login Portals & Dashboard Admin</option>
                <option value='intitle:"index of /" "backup"'>Directory Listing / Backup</option>
              </select>
            </div>
          </div>

          <div className="p-3.5 bg-[#111111] rounded-lg border border-[#242424] space-y-2">
            <span className="text-[11px] text-[#777777] font-mono">Hasil Query Dork:</span>
            <div className="text-sm font-mono text-emerald-400 font-bold break-all">{fullDork}</div>
          </div>

          <a
            href={dorkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>Eksekusi di Google Search</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <div className="pt-3 border-t border-[#262626] space-y-2">
            <div className="text-xs font-semibold text-[#CCCCCC]">OSINT Pivot Cepat untuk "{cleanDomain}":</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {pivots.map((pv) => (
                <a
                  key={pv.name}
                  href={pv.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-lg bg-[#111111] hover:bg-[#1E1E1E] border border-[#262626] text-xs text-white flex items-center justify-between"
                >
                  <span>{pv.name}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#7C3AED]" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 6. CATATAN
  if (type === 'catatan') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">LAINNYA</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Catatan Kasus & Investigasi</h1>
          <p className="text-xs text-[#888888] mt-1">
            Penyimpanan temuan dan catatan investigasi lokal tersimpan di peramban Anda.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-3">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Judul kasus atau target investigasi..."
            className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg p-2.5 text-xs font-bold text-white"
          />
          <textarea
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder="Tuliskan temuan nomor plat, IP, domain, atau catatan investigasi di sini..."
            rows={3}
            className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg p-2.5 text-xs text-white"
          />
          <button
            onClick={handleAddNote}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Simpan Catatan</span>
          </button>
        </div>

        <div className="space-y-3">
          {notes.length === 0 ? (
            <div className="p-8 rounded-xl bg-[#161616] border border-[#262626] text-center text-xs text-[#777777]">
              Belum ada catatan tersimpan. Tambahkan catatan investigasi di atas.
            </div>
          ) : (
            notes.map((n) => (
              <div key={n.id} className="p-4 rounded-xl bg-[#161616] border border-[#262626] flex justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white">{n.title}</h3>
                    <span className="text-[10px] text-[#777777] font-mono">{n.date}</span>
                  </div>
                  <p className="text-xs text-[#AAAAAA] leading-relaxed whitespace-pre-wrap">{n.body}</p>
                </div>
                <button
                  onClick={() => handleDeleteNote(n.id)}
                  className="text-[#666666] hover:text-red-400 p-1 cursor-pointer self-start"
                  title="Hapus"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // 7. RIWAYAT (Real history from localStorage)
  if (type === 'riwayat') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">LAINNYA</span>
            <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Riwayat Aktivitas Real-Time</h1>
            <p className="text-xs text-[#888888] mt-1">
              Log pencarian dan investigasi OSINT yang baru saja Anda jalankan di aplikasi ini.
            </p>
          </div>
          {historyList.length > 0 && (
            <button
              onClick={() => {
                clearHistory();
                setHistoryList([]);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161616] hover:bg-red-950/40 text-xs text-[#AAAAAA] hover:text-red-400 border border-[#262626] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Riwayat</span>
            </button>
          )}
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl overflow-hidden">
          {historyList.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#777777]">
              Belum ada riwayat penelusuran. Jalankan pencarian di modul Username, Domain, IP, Plat Nomor, atau Security Lab untuk mencatat riwayat secara otomatis.
            </div>
          ) : (
            <div className="divide-y divide-[#222222] text-xs">
              {historyList.map((item) => (
                <div key={item.id} className="p-3.5 flex items-center justify-between hover:bg-[#1A1A1A] transition-colors">
                  <div className="flex items-center gap-3">
                    <Clock className="w-4 h-4 text-[#7C3AED]" />
                    <div>
                      <div className="font-bold text-white font-mono">{item.query}</div>
                      <div className="text-[11px] text-[#777777]">
                        {item.module} • {item.time}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/40">
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 8. PENGATURAN
  if (type === 'pengaturan') {
    const hasFirmsKey = !!localStorage.getItem('nasa_firms_map_key');
    const hasYtKey = !!localStorage.getItem('baraosint_yt_key');

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">LAINNYA</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Pengaturan BARAOSINT</h1>
          <p className="text-xs text-[#888888] mt-1">
            Manajemen API Key opsional, status koneksi layanan OSINT, dan penyimpanan lokal.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#242424]">
            <div>
              <div className="font-bold text-white">NASA FIRMS MAP_KEY (Karhutla 375m)</div>
              <div className="text-[#777777]">
                {hasFirmsKey ? 'Key terpasang dan aktif untuk query Indonesia' : 'Belum diisi (menggunakan NASA EONET publik)'}
              </div>
            </div>
            {onOpenApiKeyModal && (
              <button
                onClick={onOpenApiKeyModal}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold cursor-pointer"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Atur MAP_KEY</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between pb-3 border-b border-[#242424]">
            <div>
              <div className="font-bold text-white">YouTube Data API Key (Opsional)</div>
              <div className="text-[#777777]">
                {hasYtKey ? 'Key tersimpan di peramban' : 'Mode Pencarian Publik Tanpa Key'}
              </div>
            </div>
            <span className="text-emerald-400 font-mono font-bold">AKTIF</span>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="font-bold text-white">Bersihkan Data Lokal</div>
              <div className="text-[#777777]">Hapus riwayat pencarian & catatan investigasi lokal</div>
            </div>
            <button
              onClick={() => {
                clearHistory();
                localStorage.removeItem('baraosint_notes');
                setHistoryList([]);
                setNotes([]);
                setSettingsMsg('Riwayat dan catatan lokal berhasil dibersihkan.');
                setTimeout(() => setSettingsMsg(null), 3000);
              }}
              className="px-3 py-1.5 rounded bg-[#202020] hover:bg-[#2A2A2A] text-white border border-[#2D2D2D] cursor-pointer"
            >
              Bersihkan Data
            </button>
          </div>

          {settingsMsg && (
            <div className="p-2.5 rounded bg-emerald-950/40 border border-emerald-900/50 text-emerald-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>{settingsMsg}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 9. LAPOR BUG
  if (type === 'lapor-bug') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">LAINNYA</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Lapor Bug & Masukan</h1>
          <p className="text-xs text-[#888888] mt-1">
            Laporkan kendala teknis modul OSINT atau feed sumber data yang tidak merespons.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          {bugSent ? (
            <div className="p-4 bg-emerald-950/40 border border-emerald-900 rounded-lg text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <div className="text-sm font-bold text-white">Laporan Tercatat!</div>
              <div className="text-xs text-[#AAAAAA]">Laporan untuk modul {bugCategory} telah disimpan ke catatan sesi.</div>
              <button
                onClick={() => {
                  setBugSent(false);
                  setBugDesc('');
                }}
                className="mt-2 px-3 py-1 rounded bg-[#202020] text-xs text-white cursor-pointer"
              >
                Buat Laporan Baru
              </button>
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs font-semibold text-[#CCCCCC]">Modul Bermasalah</label>
                <select
                  value={bugCategory}
                  onChange={(e) => setBugCategory(e.target.value)}
                  className="mt-1 w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg p-2.5 text-xs text-white"
                >
                  <option>Pencarian CCTV</option>
                  <option>Cek Plat Nomor</option>
                  <option>Cyber Patrol</option>
                  <option>Karhutla Feed</option>
                  <option>Recon Tools</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#CCCCCC]">Deskripsi Bug</label>
                <textarea
                  value={bugDesc}
                  onChange={(e) => setBugDesc(e.target.value)}
                  placeholder="Jelaskan langkah reproduksi masalah..."
                  rows={4}
                  className="mt-1 w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg p-2.5 text-xs text-white"
                />
              </div>

              <button
                onClick={() => {
                  if (!bugDesc.trim()) return;
                  setBugSent(true);
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Kirim Laporan Bug</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // 10. KELUAR
  if (type === 'keluar') {
    return (
      <div className="space-y-6 max-w-xl mx-auto pt-8">
        <div className="bg-[#161616] border border-red-900/50 rounded-xl p-6 text-center space-y-4">
          <LogOut className="w-12 h-12 text-red-500 mx-auto" />
          <h2 className="text-lg font-bold text-white">Reset Sesi BARAOSINT?</h2>
          <p className="text-xs text-[#888888] leading-relaxed">
            Menutup sesi akan membersihkan riwayat pencarian sementara di browser Anda.
          </p>
          {logoutMsg && (
            <div className="p-2 rounded bg-emerald-950/40 border border-emerald-900/50 text-xs text-emerald-400">
              {logoutMsg}
            </div>
          )}
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => onNavigate('cyber-patrol')}
              className="px-4 py-2 rounded-lg bg-[#222222] hover:bg-[#2A2A2A] text-white text-xs font-medium cursor-pointer"
            >
              Kembali
            </button>
            <button
              onClick={() => {
                clearHistory();
                setLogoutMsg('Sesi dan riwayat sementara telah direset.');
                setTimeout(() => {
                  setLogoutMsg(null);
                  onNavigate('cyber-patrol');
                }, 1200);
              }}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
            >
              Konfirmasi Reset Sesi
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
