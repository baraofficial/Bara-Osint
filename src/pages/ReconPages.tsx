import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Mail,
  Globe,
  MapPin,
  Phone,
  Database,
  Gamepad2,
  Zap,
  CheckCircle2,
  XCircle,
  ExternalLink,
  RotateCcw,
  Sparkles,
  User,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { MenuId } from '../types';
import { INDONESIAN_PREFIXES, PLN_UNIT_CODES } from '../data/referenceData';
import { addHistory } from '../utils/history';

interface ReconPageProps {
  type: MenuId;
}

export const ReconPage: React.FC<ReconPageProps> = ({ type }) => {
  const defaultQueryForType = (t: MenuId) => {
    switch (t) {
      case 'username':
        return 'torvalds';
      case 'email':
        return 'info@bmkg.go.id';
      case 'domain':
        return 'bmkg.go.id';
      case 'ip-lookup':
        return '8.8.8.8';
      case 'nomor-wa':
        return '081234567890';
      case 'id-game':
        return 'Roblox';
      case 'pln':
        return '511034891234';
      default:
        return '';
    }
  };

  const [query, setQuery] = useState(() => defaultQueryForType(type));
  const [gamePlatform, setGamePlatform] = useState<'roblox' | 'minecraft' | 'chess' | 'lichess' | 'opendota'>('roblox');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  const runLookup = useCallback(
    async (overrideTarget?: string, overrideGame?: string) => {
      const target = (overrideTarget ?? query).trim();
      if (!target && type !== 'ip-lookup' && type !== 'gempa') return;

      setIsLoading(true);
      setError(null);

      try {
        if (type === 'username') {
          const r = await fetch(`/api/osint/username?target=${encodeURIComponent(target)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || 'Gagal memeriksa username');
          setResult(j);
          addHistory(target, 'Username Recon', `${j.foundCount}/${j.totalChecked} DITEMUKAN`);
        } else if (type === 'email') {
          const r = await fetch(`/api/osint/email?target=${encodeURIComponent(target)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || 'Gagal memeriksa email');
          setResult(j);
          addHistory(target, 'Email Recon', j.hasMx ? 'MX VALID' : 'NO MX');
        } else if (type === 'domain') {
          const r = await fetch(`/api/osint/domain?target=${encodeURIComponent(target)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || 'Gagal menganalisis domain');
          setResult(j);
          addHistory(j.domain, 'Domain Intelligence', `${j.a?.length || 0} A RECORD`);
        } else if (type === 'ip-lookup') {
          const r = await fetch(`/api/osint/ip?target=${encodeURIComponent(target)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || 'Gagal melakukan IP lookup');
          setResult(j);
          if (!target && j.ip) setQuery(j.ip);
          addHistory(j.ip, 'IP Lookup', `${j.countryCode} • ${j.asn}`);
        } else if (type === 'id-game') {
          const g = overrideGame || gamePlatform;
          const r = await fetch(`/api/osint/game?game=${encodeURIComponent(g)}&target=${encodeURIComponent(target)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || 'Akun game tidak ditemukan');
          setResult(j);
          addHistory(`${g}:${target}`, 'ID Game Recon', j.username);
        } else if (type === 'gempa') {
          const r = await fetch('/api/osint/gempa');
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || 'Gagal memuat data BMKG');
          setResult(j);
        }
      } catch (e: any) {
        setError(e?.message || 'Terjadi kesalahan saat memuat data');
        setResult(null);
      } finally {
        setIsLoading(false);
      }
    },
    [query, type, gamePlatform]
  );

  // Auto-load live data for BMKG Gempa and initial defaults
  useEffect(() => {
    if (type === 'gempa') {
      runLookup();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  // 1. USERNAME RECON
  if (type === 'username') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">RECON</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Username Recon (Live API Probe)</h1>
          <p className="text-xs text-[#888888] mt-1">
            Pengecekan username secara real-time ke 10 API publik (GitHub, GitLab, Dev.to, HackerNews, Keybase, Docker Hub, Chess.com, Lichess, Minecraft, Roblox).
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runLookup()}
                placeholder="Masukkan username target (contoh: torvalds)..."
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-11 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555]"
              />
            </div>
            <button
              onClick={() => runLookup()}
              disabled={isLoading}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isLoading ? 'Memindai...' : 'Pindai Live'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-8 text-center space-y-3">
            <RotateCcw className="w-8 h-8 text-[#7C3AED] animate-spin mx-auto" />
            <div className="text-sm font-bold text-white">Memeriksa 10 API Publik Secara Real-Time...</div>
          </div>
        ) : result ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl overflow-hidden p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[#7C3AED]" />
                <span className="text-sm font-bold text-white">Hasil Live: @{result.username}</span>
              </div>
              <span className="text-xs font-mono text-emerald-400">
                {result.foundCount} Ditemukan • {result.totalChecked - result.foundCount} Tidak Ditemukan
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.platforms.map((p: any, idx: number) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-[#111111] border border-[#242424] hover:border-[#333333] transition-colors flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {p.found ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#555555] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-2">
                        <span>{p.name}</span>
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.2 rounded ${
                            p.found ? 'bg-emerald-950 text-emerald-300' : 'bg-[#1F1F1F] text-[#777777]'
                          }`}
                        >
                          {p.found ? 'FOUND' : 'NOT FOUND'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#777777] mt-0.5 truncate">{p.details}</div>
                    </div>
                  </div>

                  {p.found && (
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#7C3AED] hover:text-[#9F67FF] p-1 shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center text-xs text-[#777777]">
            Masukkan username lalu klik <span className="text-white font-semibold">Pindai Live</span> untuk memeriksa akun di 10 platform publik.
          </div>
        )}
      </div>
    );
  }

  // 2. EMAIL RECON
  if (type === 'email') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">RECON</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Email Reconnaissance (Live DNS & Gravatar)</h1>
          <p className="text-xs text-[#888888] mt-1">
            Validasi sintaks, deteksi disposable email via Debounce API, pemeriksaan DNS MX/SPF/DMARC langsung, dan profil Gravatar.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Mail className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="email"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runLookup()}
                placeholder="nama.target@domain.com"
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-11 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555]"
              />
            </div>
            <button
              onClick={() => runLookup()}
              disabled={isLoading}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isLoading ? 'Menganalisis...' : 'Analisis Live'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!isLoading && result ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[11px] text-[#777777]">Status Mail Server (MX)</div>
                <div className={`text-sm font-bold mt-1 flex items-center gap-1.5 ${result.hasMx ? 'text-emerald-400' : 'text-red-400'}`}>
                  {result.hasMx ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  <span>{result.hasMx ? `${result.mx.length} MX Aktif` : 'Tidak Ada MX Record'}</span>
                </div>
              </div>
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[11px] text-[#777777]">Disposable / Email Sementara</div>
                <div className={`text-sm font-bold mt-1 ${result.disposable ? 'text-red-400' : 'text-emerald-400'}`}>
                  {result.disposable ? 'YA (Disposable Domain)' : 'TIDAK (Domain Permanen)'}
                </div>
              </div>
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[11px] text-[#777777]">Gravatar Publik</div>
                <div className="text-sm font-bold text-white mt-1">
                  {result.gravatar ? result.gravatar.displayName : 'Tidak Terdaftar'}
                </div>
              </div>
            </div>

            {result.gravatar && (
              <div className="p-3 rounded-lg bg-[#111111] border border-[#242424] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {result.gravatar.avatarUrl && (
                    <img src={result.gravatar.avatarUrl} alt="Gravatar" className="w-10 h-10 rounded-full border border-[#333333]" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-white">{result.gravatar.displayName}</div>
                    <div className="text-[11px] text-[#888888]">{result.gravatar.aboutMe || 'Profil Gravatar publik aktif'}</div>
                  </div>
                </div>
                <a
                  href={result.gravatar.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#7C3AED] hover:underline flex items-center gap-1"
                >
                  <span>Profil</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            <div className="p-4 rounded-lg bg-[#111111] border border-[#242424] space-y-2 text-xs">
              <div className="font-bold text-white">DNS MX, SPF & DMARC ({result.domain}):</div>
              <div className="font-mono text-[#AAAAAA] space-y-1 break-all">
                {result.mx.length > 0 ? (
                  result.mx.map((m: any, i: number) => (
                    <div key={i}>• MX [{m.priority}]: {m.exchange}</div>
                  ))
                ) : (
                  <div>• MX: Tidak ditemukan</div>
                )}
                <div>• SPF: {result.spf || 'Tidak ada catatan SPF'}</div>
                <div>• DMARC: {result.dmarc || 'Tidak ada catatan DMARC'}</div>
                <div>• MD5 Hash: {result.md5Hash}</div>
              </div>
            </div>
          </div>
        ) : !isLoading ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center text-xs text-[#777777]">
            Masukkan alamat email lalu klik <span className="text-white font-semibold">Analisis Live</span>.
          </div>
        ) : null}
      </div>
    );
  }

  // 3. DOMAIN OSINT
  if (type === 'domain') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">RECON</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Domain Intelligence (DNS + RDAP + TLS)</h1>
          <p className="text-xs text-[#888888] mt-1">
            Query langsung DNS (A/AAAA/MX/NS/TXT), IANA RDAP WHOIS, inspeksi sertifikat SSL/TLS live, dan pencacahan subdomain.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Globe className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runLookup()}
                placeholder="domain-target.com / .go.id"
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-11 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555]"
              />
            </div>
            <button
              onClick={() => runLookup()}
              disabled={isLoading}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isLoading ? 'Mengquery...' : 'Lookup Live'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!isLoading && result ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
              <span className="text-sm font-bold text-white font-mono">{result.domain}</span>
              <span className="text-xs text-emerald-400 font-mono bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/40">
                DNS RESOLVED
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424] space-y-1">
                <span className="text-[#777777]">RDAP Registrar & Tanggal:</span>
                {result.rdap ? (
                  <div className="text-white space-y-0.5">
                    <div className="font-semibold">{result.rdap.registrar}</div>
                    <div className="text-[11px] font-mono text-[#AAAAAA]">
                      Dibuat: {result.rdap.created?.slice(0, 10) || '-'} • Expired: {result.rdap.expires?.slice(0, 10) || '-'}
                    </div>
                  </div>
                ) : (
                  <div className="text-[#888888]">Server RDAP TLD tidak merespons</div>
                )}
              </div>

              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424] space-y-1">
                <span className="text-[#777777]">Name Servers (NS):</span>
                <div className="font-mono text-[#CCCCCC] break-all">
                  {result.ns.length > 0 ? result.ns.join(', ') : '-'}
                </div>
              </div>

              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424] space-y-1">
                <span className="text-[#777777]">IPv4 (A) & IPv6 (AAAA):</span>
                <div className="font-mono text-emerald-400 break-all">
                  {result.a.length > 0 ? result.a.join(', ') : '-'}
                </div>
                {result.aaaa.length > 0 && (
                  <div className="font-mono text-[10px] text-[#888888] break-all">{result.aaaa.join(', ')}</div>
                )}
              </div>

              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424] space-y-1">
                <span className="text-[#777777]">Sertifikat SSL/TLS Live:</span>
                {result.tls ? (
                  <div className="text-white space-y-0.5">
                    <div className="font-semibold">{result.tls.issuer}</div>
                    <div className="text-[11px] font-mono text-[#AAAAAA]">
                      Valid s/d: {result.tls.validTo}
                    </div>
                  </div>
                ) : (
                  <div className="text-[#888888]">Port 443 tidak merespons TLS</div>
                )}
              </div>
            </div>

            {result.subdomains?.length > 0 && (
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424] space-y-2">
                <div className="text-xs font-bold text-white">Subdomain Ditemukan ({result.subdomains.length}):</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
                  {result.subdomains.map((s: any, i: number) => (
                    <div key={i} className="flex items-center justify-between bg-[#161616] px-2.5 py-1 rounded border border-[#222222]">
                      <span className="text-[#DDDDDD] truncate">{s.host}</span>
                      <span className="text-emerald-400 shrink-0 ml-2">{s.ip}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : !isLoading ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center text-xs text-[#777777]">
            Masukkan domain target lalu klik <span className="text-white font-semibold">Lookup Live</span>.
          </div>
        ) : null}
      </div>
    );
  }

  // 4. IP LOOKUP
  if (type === 'ip-lookup') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">RECON</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">IP Lookup & Geolocation (Live)</h1>
          <p className="text-xs text-[#888888] mt-1">
            Penelusuran geolokasi, ASN, ISP, zona waktu, serta Reverse DNS (PTR) secara real-time.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <MapPin className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runLookup()}
                placeholder="Contoh: 8.8.8.8 atau 103.247.12.88"
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-11 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555]"
              />
            </div>
            <button
              onClick={() => runLookup()}
              disabled={isLoading}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Lacak Live</span>
            </button>
            <button
              onClick={() => runLookup('')}
              disabled={isLoading}
              className="px-4 py-2.5 rounded-lg bg-[#202020] hover:bg-[#2A2A2A] text-xs text-[#CCCCCC] border border-[#2D2D2D] cursor-pointer"
            >
              Cek IP Publik
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!isLoading && result ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[10px] text-[#777777]">Negara / Wilayah</div>
                <div className="text-sm font-bold text-white mt-1">
                  {result.flag} {result.country} ({result.countryCode})
                </div>
                <div className="text-[10px] text-[#888888] mt-0.5">
                  {result.city}, {result.region}
                </div>
              </div>
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[10px] text-[#777777]">ISP / Organisasi</div>
                <div className="text-sm font-bold text-white mt-1 truncate">{result.isp}</div>
                <div className="text-[10px] text-[#888888] mt-0.5 truncate">{result.org}</div>
              </div>
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[10px] text-[#777777]">Autonomous System</div>
                <div className="text-sm font-bold font-mono text-emerald-400 mt-1">{result.asn}</div>
                <div className="text-[10px] text-[#888888] mt-0.5 truncate">{result.domain}</div>
              </div>
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[10px] text-[#777777]">Reverse DNS (PTR)</div>
                <div className="text-xs font-mono font-bold text-white mt-1 break-all">
                  {result.reverseDns?.length > 0 ? result.reverseDns[0] : 'Tidak ada PTR'}
                </div>
              </div>
            </div>

            <div className="p-3 bg-[#111111] rounded-lg border border-[#242424] text-xs font-mono text-[#AAAAAA] flex flex-wrap items-center justify-between gap-2">
              <span>
                Koordinat: {result.lat}, {result.lon} ({result.ip} • {result.type})
              </span>
              <span className="text-[#7C3AED]">
                Zona Waktu: {result.timezone} ({result.utcOffset})
              </span>
            </div>
          </div>
        ) : !isLoading ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center text-xs text-[#777777]">
            Masukkan alamat IPv4/IPv6 atau domain lalu klik <span className="text-white font-semibold">Lacak Live</span>.
          </div>
        ) : null}
      </div>
    );
  }

  // 5. NOMOR WA (Real Indonesian Cellular Prefix Decoder + E.164 Validator + Direct WA Link)
  if (type === 'nomor-wa') {
    const digitsOnly = query.replace(/[^0-9]/g, '');
    const normalized08 = digitsOnly.startsWith('62')
      ? '0' + digitsOnly.slice(2)
      : digitsOnly.startsWith('8')
      ? '0' + digitsOnly
      : digitsOnly;
    const e164 = normalized08.startsWith('0') ? '62' + normalized08.slice(1) : digitsOnly;
    const prefix4 = normalized08.slice(0, 4);
    const opInfo = INDONESIAN_PREFIXES[prefix4];
    const isValidLength = normalized08.length >= 10 && normalized08.length <= 13 && normalized08.startsWith('08');

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">INDONESIA</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Nomor WhatsApp & Operator Seluler</h1>
          <p className="text-xs text-[#888888] mt-1">
            Normalisasi E.164 (+62), identifikasi operator & merek kartu seluler Indonesia berdasarkan tabel prefix alokasi resmi, serta tautan chat WhatsApp langsung.
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Phone className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="081234567890 / +6281234567890"
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-11 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555]"
              />
            </div>
            <button
              onClick={() => addHistory(normalized08, 'Nomor WA', opInfo ? opInfo.operator : 'CEK FORMAT')}
              className="px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors cursor-pointer shrink-0"
            >
              Simpan ke Riwayat
            </button>
          </div>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
              <div className="text-[10px] text-[#777777]">Operator & Kartu</div>
              <div className={`text-sm font-bold mt-1 ${opInfo ? opInfo.colorClass : 'text-[#888888]'}`}>
                {opInfo ? opInfo.operator : 'Prefix Tidak Dikenali'}
              </div>
              <div className="text-[10px] text-[#888888] mt-0.5">
                {opInfo ? `${opInfo.brand} (Prefix ${prefix4})` : `Prefix: ${prefix4 || '-'}`}
              </div>
            </div>

            <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
              <div className="text-[10px] text-[#777777]">Format Internasional (E.164)</div>
              <div className="text-sm font-bold font-mono text-emerald-400 mt-1">+{e164 || '-'}</div>
              <div className="text-[10px] text-[#888888] mt-0.5">
                {isValidLength ? `Valid (${normalized08.length} digit)` : `Panjang ${normalized08.length} digit (standar 10-13)`}
              </div>
            </div>

            <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
              <div className="text-[10px] text-[#777777]">Dukungan Jaringan</div>
              <div className="text-sm font-bold text-white mt-1">{opInfo?.network || '-'}</div>
              <div className="text-[10px] text-[#888888] mt-0.5">Alokasi Nomor Kominfo RI</div>
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-[#888888]">
              Buka percakapan WhatsApp langsung tanpa menyimpan nomor ke kontak:
            </div>
            <a
              href={`https://wa.me/${e164}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Buka wa.me/+{e164}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  // 6. SUMBER PUBLIK
  if (type === 'sumber-publik') {
    const sources = [
      { name: 'Kemenkumham AHU', cat: 'Hukum & Korporasi', desc: 'Pengecekan profil legalitas PT, CV, Yayasan, dan Notaris resmi di Indonesia.', url: 'https://ahu.go.id' },
      { name: 'INAPROC / LKPP Pengadaan', cat: 'Tender Nasional', desc: 'Pemantauan pengadaan barang/jasa pemerintah, pemenang tender, dan HPS proyek.', url: 'https://inaproc.id' },
      { name: 'PDDikti Kemdikbud', cat: 'Akademik & Pendidikan', desc: 'Verifikasi data perguruan tinggi, status mahasiswa, dosen, dan akreditasi prodi.', url: 'https://pddikti.kemdiktisaintek.go.id' },
      { name: 'Putusan Mahkamah Agung', cat: 'Yurisprudensi & Kasus', desc: 'Direktori berkas putusan pengadilan pidana, perdata, tipikor, dan tata usaha negara.', url: 'https://putusan3.mahkamahagung.go.id' },
      { name: 'BPOM Cek Produk', cat: 'Kesehatan & Konsumen', desc: 'Pemeriksaan nomor registrasi izin edar obat, kosmetik, pangan, dan suplemen.', url: 'https://cekbpom.pom.go.id' },
      { name: 'PSE Komdigi / Kominfo RI', cat: 'Sistem Elektronik', desc: 'Daftar Penyelenggara Sistem Elektronik (PSE) domestik dan asing yang terdaftar.', url: 'https://pse.kominfo.go.id' },
      { name: 'e-LHKPN KPK', cat: 'Transparansi Publik', desc: 'Portal pengumuman Laporan Harta Kekayaan Penyelenggara Negara resmi KPK.', url: 'https://elhkpn.kpk.go.id' },
      { name: 'OSS BKPM', cat: 'Perizinan Usaha', desc: 'Sistem Perizinan Berusaha Terintegrasi Secara Elektronik (NIB & KBLI).', url: 'https://oss.go.id' },
    ];

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">RECON</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Sumber Publik Indonesia</h1>
          <p className="text-xs text-[#888888] mt-1">
            Direktori resmi portal data terbuka kementerian, lembaga peradilan, dan otoritas publik Republik Indonesia.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {sources.map((src, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] transition-all flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-[#7C3AED] bg-[#7C3AED]/10 px-2 py-0.5 rounded border border-[#7C3AED]/30">
                    {src.cat}
                  </span>
                  <Database className="w-4 h-4 text-[#666666]" />
                </div>
                <h3 className="text-sm font-bold text-white mt-2">{src.name}</h3>
                <p className="text-xs text-[#888888] mt-1 leading-relaxed">{src.desc}</p>
              </div>

              <a
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="pt-2 border-t border-[#222222] text-xs text-[#7C3AED] hover:text-[#A78BFA] flex items-center justify-between font-medium"
              >
                <span>Akses Portal Resmi</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 7. ID GAME (Real Live Game Profile APIs: Roblox, Minecraft, Chess.com, Lichess, OpenDota)
  if (type === 'id-game') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">INDONESIA</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">ID Game Intelligence (Live API)</h1>
          <p className="text-xs text-[#888888] mt-1">
            Pencarian akun pemain secara real-time melalui API resmi Roblox, Minecraft (Mojang), Chess.com, Lichess, dan Dota 2 (OpenDota).
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-4">
              <select
                value={gamePlatform}
                onChange={(e) => {
                  const val = e.target.value as any;
                  setGamePlatform(val);
                  setResult(null);
                  setError(null);
                }}
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg px-3 py-2.5 text-xs text-white font-semibold"
              >
                <option value="roblox">Roblox (Username)</option>
                <option value="minecraft">Minecraft Java (Username)</option>
                <option value="chess">Chess.com (Username)</option>
                <option value="lichess">Lichess (Username)</option>
                <option value="opendota">Dota 2 / OpenDota (Account ID)</option>
              </select>
            </div>
            <div className="sm:col-span-5 relative">
              <Gamepad2 className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runLookup()}
                placeholder={gamePlatform === 'opendota' ? 'Account ID (contoh: 70388657)' : 'Username pemain...'}
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-11 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555]"
              />
            </div>
            <button
              onClick={() => runLookup()}
              disabled={isLoading}
              className="sm:col-span-3 flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Cek Akun Live</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!isLoading && result ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
              <div className="flex items-center gap-3">
                {result.avatar && (
                  <img src={result.avatar} alt={result.username} className="w-10 h-10 rounded-lg border border-[#333333]" />
                )}
                <div>
                  <span className="text-xs text-[#888888]">{result.game}</span>
                  <div className="text-sm font-bold text-white">{result.displayName} (@{result.username})</div>
                </div>
              </div>
              <a
                href={result.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-[#7C3AED] hover:underline flex items-center gap-1"
              >
                <span>Buka Profil</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[#777777]">Player ID / UUID</div>
                <div className="text-xs font-mono font-bold text-white mt-1 break-all">{result.id}</div>
              </div>
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[#777777]">Tanggal Bergabung / Info</div>
                <div className="text-sm font-bold text-emerald-400 mt-1">{result.created}</div>
              </div>
              <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
                <div className="text-[#777777]">Status Akun</div>
                <div className={`text-sm font-bold mt-1 ${result.banned ? 'text-red-400' : 'text-white'}`}>
                  {result.banned ? 'Diblokir / Banned' : result.verified ? 'Aktif (Terverifikasi)' : 'Aktif'}
                </div>
              </div>
            </div>

            <div className="p-3 bg-[#111111] rounded-lg border border-[#242424] text-xs text-[#AAAAAA]">
              {result.description}
            </div>
          </div>
        ) : !isLoading ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center text-xs text-[#777777]">
            Pilih platform game dan masukkan username/ID lalu klik <span className="text-white font-semibold">Cek Akun Live</span>.
          </div>
        ) : null}
      </div>
    );
  }

  // 8. PLN (Real IDPEL Structure Validator & Official UID/UIW Prefix Decoder)
  if (type === 'pln') {
    const cleanId = query.replace(/[^0-9]/g, '');
    const prefix2 = cleanId.slice(0, 2);
    const unitInfo = PLN_UNIT_CODES[prefix2];
    const isValidLen = cleanId.length === 11 || cleanId.length === 12;

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4">
          <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">INDONESIA</span>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Analisis ID Pelanggan PLN</h1>
          <p className="text-xs text-[#888888] mt-1">
            Validasi struktur 11–12 digit IDPEL / Nomor Meter PLN serta identifikasi kode Unit Induk Distribusi / Wilayah (UID/UIW) resmi PT PLN (Persero).
          </p>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Zap className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ID Pelanggan (12 digit) atau Nomor Meter (11 digit)..."
                className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-11 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555]"
              />
            </div>
            <button
              onClick={() => addHistory(cleanId || query, 'PLN IDPEL', unitInfo ? unitInfo.unit : 'INVALID')}
              className="px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-xs transition-colors cursor-pointer shrink-0"
            >
              Simpan ke Riwayat
            </button>
          </div>
        </div>

        <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
              <div className="text-[10px] text-[#777777]">Validasi Format Nomor</div>
              <div className={`text-sm font-bold mt-1 ${isValidLen ? 'text-emerald-400' : 'text-amber-400'}`}>
                {cleanId.length === 12
                  ? 'Valid IDPEL (12 Digit)'
                  : cleanId.length === 11
                  ? 'Valid No. Meter (11 Digit)'
                  : `Panjang ${cleanId.length} digit (standar 11/12)`}
              </div>
            </div>
            <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
              <div className="text-[10px] text-[#777777]">Unit Induk PLN (Kode {prefix2 || '--'})</div>
              <div className="text-sm font-bold text-white mt-1">{unitInfo?.unit || 'Kode Wilayah Belum Dikenali'}</div>
            </div>
            <div className="p-3 bg-[#111111] rounded-lg border border-[#242424]">
              <div className="text-[10px] text-[#777777]">Provinsi / Cakupan Area</div>
              <div className="text-sm font-bold text-emerald-400 mt-1">{unitInfo?.wilayah || '-'}</div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#262626] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="text-[#888888]">
              Untuk detail tagihan & nama pelanggan terproteksi, akses portal resmi PT PLN:
            </span>
            <a
              href="https://portal.pln.co.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-[#7C3AED] hover:underline font-semibold"
            >
              <span>Buka Portal Resmi PLN</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  // 9. GEMPA BMKG LIVE
  if (type === 'gempa') {
    const latest = result?.latest;
    const m5List: any[] = result?.m5List || [];
    const feltList: any[] = result?.feltList || [];

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="border-b border-[#262626] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">INDONESIA</span>
            <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">Gempa Bumi BMKG Live (TEWS API)</h1>
            <p className="text-xs text-[#888888] mt-1">
              Data seismik resmi real-time langsung dari server Open Data BMKG (`data.bmkg.go.id`).
            </p>
          </div>
          <button
            onClick={() => runLookup()}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] text-xs text-white cursor-pointer self-start"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#7C3AED]' : ''}`} />
            <span>Segarkan BMKG</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLoading && !result ? (
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center space-y-2">
            <RotateCcw className="w-8 h-8 text-[#7C3AED] animate-spin mx-auto" />
            <div className="text-xs text-[#888888]">Mengambil telemetri seismik langsung dari BMKG...</div>
          </div>
        ) : latest ? (
          <>
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                  <span className="text-xs font-mono font-bold text-red-400">AUTOGEMPA TERKINI BMKG</span>
                </div>
                <span className="text-xs font-mono text-[#777777]">
                  {latest.Tanggal} • {latest.Jam}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <div className="w-24 h-24 rounded-xl bg-red-950/60 border border-red-800 flex flex-col items-center justify-center shrink-0">
                  <div className="text-3xl font-black text-red-400 font-mono">{latest.Magnitude}</div>
                  <div className="text-[10px] text-red-300 font-bold uppercase mt-0.5">Magnitudo</div>
                </div>

                <div className="space-y-1.5 flex-1">
                  <h3 className="text-base font-bold text-white">{latest.Wilayah}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#AAAAAA] font-mono">
                    <span>Kedalaman: <strong className="text-white">{latest.Kedalaman}</strong></span>
                    <span>•</span>
                    <span>Koordinat: <strong className="text-white">{latest.Lintang} - {latest.Bujur}</strong></span>
                  </div>
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/40">
                      {latest.Potensi}
                    </span>
                    {latest.Dirasakan && (
                      <span className="text-[11px] text-amber-300 bg-amber-950/30 px-2 py-0.5 rounded border border-amber-900/40">
                        Dirasakan: {latest.Dirasakan}
                      </span>
                    )}
                  </div>
                </div>

                {latest.shakemapUrl && (
                  <a
                    href={latest.shakemapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 group"
                    title="Klik untuk memperbesar Peta Guncangan BMKG"
                  >
                    <img
                      src={latest.shakemapUrl}
                      alt="Shakemap BMKG"
                      className="w-28 h-28 object-cover rounded-lg border border-[#333333] group-hover:border-[#7C3AED]"
                    />
                  </a>
                )}
              </div>
            </div>

            {/* M >= 5.0 Terkini */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#888888] uppercase tracking-wider">
                15 Gempa Terkini (M ≥ 5.0) — BMKG
              </div>
              <div className="space-y-2">
                {m5List.slice(0, 8).map((q: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-lg bg-[#161616] hover:bg-[#1E1E1E] border border-[#262626] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-lg bg-[#111111] border border-[#262626] flex items-center justify-center font-mono font-bold text-amber-400 text-sm shrink-0">
                        {q.Magnitude}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">{q.Wilayah}</div>
                        <div className="text-[10px] text-[#777777] font-mono mt-0.5">
                          Kedalaman: {q.Kedalaman} • {q.Tanggal} {q.Jam} • ({q.Lintang}, {q.Bujur})
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/20 px-2 py-0.5 rounded self-start sm:self-center">
                      {q.Potensi}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {feltList.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#888888] uppercase tracking-wider">
                  Gempa Dirasakan Terbaru — BMKG
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {feltList.slice(0, 6).map((q: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-lg bg-[#161616] border border-[#262626] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-amber-400">M {q.Magnitude}</span>
                        <span className="text-[10px] font-mono text-[#777777]">{q.Tanggal} {q.Jam}</span>
                      </div>
                      <div className="font-semibold text-white">{q.Wilayah}</div>
                      <div className="text-[11px] text-[#AAAAAA]">MMI: {q.Dirasakan}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    );
  }

  return null;
};
