import React, { useMemo, useState } from 'react';
import {
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  LockKeyhole,
  AlertCircle,
  Loader2,
  Download,
  Terminal,
  Database,
  Eye,
  EyeOff,
} from 'lucide-react';
import { fetchApiJson } from '../utils/api';
import { addHistory } from '../utils/history';

interface BreachRecord {
  sourceEngine: string;
  name: string;
  domain: string;
  date: string;
  industry: string;
  records: number;
  passwordRisk: string;
  exposedData: string[];
  details: string;
  verified: boolean;
}

interface InfostealerRecord {
  dateCompromised: string | null;
  computerName: string;
  operatingSystem: string;
  malwarePath: string;
  ip: string;
  antiviruses: string[];
  totalCorporateServices: number;
  totalUserServices: number;
  topLoginsCount: number;
}

interface BreachScanResponse {
  target: string;
  targetType: 'email' | 'username';
  risk: {
    label: string;
    score: number;
  };
  summary: {
    totalBreaches: number;
    leakCheckRecords: number;
    infostealerHits: number;
    exposedPasteCount: number;
    leakedFields: string[];
  };
  passwordStrength: {
    plainText: number;
    easyToCrack: number;
    strongHash: number;
    unknown: number;
  } | null;
  stealers: InfostealerRecord[];
  breaches: BreachRecord[];
  sourcesStatus: {
    xposedOrNot: boolean;
    hudsonRock: boolean;
    leakCheck: boolean;
  };
  scannedAt: string;
}

async function sha1UpperHex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export const DarkWebScannerPage: React.FC = () => {
  const [tab, setTab] = useState<'identity' | 'password'>('identity');

  // Identity / Breach Scan state
  const [targetInput, setTargetInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BreachScanResponse | null>(null);
  const [breachFilter, setBreachFilter] = useState('');

  // K-Anonymity Password Checker state
  const [pwdInput, setPwdInput] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdResult, setPwdResult] = useState<{ count: number; prefix: string } | null>(null);

  const handleScan = async (overrideTarget?: string) => {
    const target = (overrideTarget ?? targetInput).trim();
    if (!target) return;
    if (overrideTarget) setTargetInput(overrideTarget);

    setLoading(true);
    setError(null);
    setBreachFilter('');
    try {
      const data = await fetchApiJson<BreachScanResponse>(
        `/api/osint/breach-scan?target=${encodeURIComponent(target)}`
      );
      setResult(data);
      addHistory(
        target,
        'Dark Web Breach Scanner',
        `${data.summary.totalBreaches} BREACH • ${data.summary.infostealerHits} STEALER`
      );
    } catch (err: any) {
      setError(err?.message || 'Gagal menjalankan pemindaian kebocoran data.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckPassword = async () => {
    if (!pwdInput) return;
    setPwdLoading(true);
    setPwdError(null);
    setPwdResult(null);
    try {
      const fullHash = await sha1UpperHex(pwdInput);
      const prefix = fullHash.slice(0, 5);
      const suffix = fullHash.slice(5);

      const res = await fetchApiJson<{ rangeData: string }>(
        `/api/osint/breach-scan?sha1prefix=${encodeURIComponent(prefix)}`
      );

      let foundCount = 0;
      const lines = (res.rangeData || '').split(/\r?\n/);
      for (const line of lines) {
        const [lineSuffix, countStr] = line.split(':');
        if (lineSuffix && lineSuffix.trim().toUpperCase() === suffix) {
          foundCount = parseInt(countStr, 10) || 0;
          break;
        }
      }
      setPwdResult({ count: foundCount, prefix });
    } catch (err: any) {
      setPwdError(err?.message || 'Gagal memeriksa hash password.');
    } finally {
      setPwdLoading(false);
    }
  };

  const handleExportJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `breach-scan-${result.target.replace(/[^a-z0-9_.-]/gi, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const filteredBreaches = useMemo(() => {
    if (!result) return [];
    const q = breachFilter.trim().toLowerCase();
    if (!q) return result.breaches;
    return result.breaches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.domain.toLowerCase().includes(q) ||
        b.industry.toLowerCase().includes(q) ||
        b.exposedData.some((d) => d.toLowerCase().includes(q))
    );
  }, [result, breachFilter]);

  const getRiskStyle = (label: string) => {
    const low = label.toLowerCase();
    if (low === 'critical' || low === 'high') return 'text-red-400';
    if (low === 'medium') return 'text-amber-400';
    return 'text-emerald-400';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#262626] pb-4">
        <div>
          <div className="text-xs font-mono text-[#7C3AED]">
            Threat Intel · XposedOrNot · HudsonRock · LeakCheck · HIBP
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">
            Dark Web Breach Scanner
          </h1>
          <p className="text-xs text-[#888888] mt-1 max-w-2xl">
            Pemindaian real-time kebocoran email dan username di dark web (indeks data breach XposedOrNot, log malware infostealer HudsonRock Cavalier, serta LeakCheck), ditambah pengecekan password bocor berbasis K-Anonymity.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#141414] border border-[#262626] self-start">
          <button
            type="button"
            onClick={() => setTab('identity')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'identity' ? 'bg-[#7C3AED] text-white' : 'text-[#888888] hover:text-white'
            }`}
          >
            Scan Email / Username
          </button>
          <button
            type="button"
            onClick={() => setTab('password')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'password' ? 'bg-[#7C3AED] text-white' : 'text-[#888888] hover:text-white'
            }`}
          >
            Cek Password (K-Anonymity)
          </button>
        </div>
      </div>

      {/* TAB 1: IDENTITY BREACH & INFOSTEALER SCAN */}
      {tab === 'identity' && (
        <div className="space-y-5">
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Radar className="w-4 h-4 text-[#666666] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleScan()}
                  placeholder="Masukkan email atau username target (contoh: user@domain.com)..."
                  className="w-full bg-[#0E0E0E] border border-[#262626] focus:border-[#7C3AED] rounded-lg pl-10 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555] outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => handleScan()}
                disabled={loading || !targetInput.trim()}
                className="px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>{loading ? 'Memindai...' : 'Pindai Kebocoran'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#777777]">
              <span>Uji cepat (sample publik):</span>
              {['test@example.com', 'admin@gmail.com'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => handleScan(sample)}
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

          {result ? (
            <div className="space-y-5">
              {/* Top 4 KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-xl bg-[#161616] border border-[#262626]">
                  <div className="text-xs text-[#888888]">Tingkat Risiko</div>
                  <div className={`text-xl font-bold mt-1 flex items-center gap-2 ${getRiskStyle(result.risk.label)}`}>
                    {result.risk.label === 'Safe' ? (
                      <ShieldCheck className="w-5 h-5" />
                    ) : (
                      <ShieldAlert className="w-5 h-5" />
                    )}
                    <span className="tabular-nums">
                      {result.risk.label} ({result.risk.score}/100)
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#161616] border border-[#262626]">
                  <div className="text-xs text-[#888888]">Insiden Data Breach</div>
                  <div className="text-xl font-bold font-mono text-white tabular-nums mt-1">
                    {result.summary.totalBreaches}
                  </div>
                  <div className="text-[11px] text-[#777777] font-mono tabular-nums mt-0.5">
                    {result.summary.leakCheckRecords} entri LeakCheck
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#161616] border border-[#262626]">
                  <div className="text-xs text-[#888888]">Log Infostealer Dark Web</div>
                  <div
                    className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                      result.summary.infostealerHits > 0 ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {result.summary.infostealerHits}
                  </div>
                  <div className="text-[11px] text-[#777777] mt-0.5">Sumber: HudsonRock Cavalier</div>
                </div>

                <div className="p-4 rounded-xl bg-[#161616] border border-[#262626] flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-[#888888]">Ekspor Laporan</div>
                    <div className="text-[11px] font-mono text-[#CCCCCC] truncate mt-1">
                      {result.target}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="mt-2 px-3 py-1.5 rounded bg-[#101010] hover:bg-[#1C1C22] border border-[#22D3EE]/50 text-[#22D3EE] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                </div>
              </div>

              {/* Password Strength Breakdown (from XposedOrNot) & Leaked Fields */}
              {(result.passwordStrength || result.summary.leakedFields.length > 0) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {result.passwordStrength && (
                    <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
                      <h2 className="text-sm font-semibold text-white border-b border-[#262626] pb-2">
                        Profil Paparan Hash Password
                      </h2>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="p-2.5 rounded-lg bg-[#111111] border border-[#242424]">
                          <div className="text-[11px] text-[#888888]">PlainText</div>
                          <div className="text-base font-mono font-bold text-red-400 tabular-nums mt-0.5">
                            {result.passwordStrength.plainText}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#111111] border border-[#242424]">
                          <div className="text-[11px] text-[#888888]">Lemah</div>
                          <div className="text-base font-mono font-bold text-amber-400 tabular-nums mt-0.5">
                            {result.passwordStrength.easyToCrack}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#111111] border border-[#242424]">
                          <div className="text-[11px] text-[#888888]">Strong Hash</div>
                          <div className="text-base font-mono font-bold text-emerald-400 tabular-nums mt-0.5">
                            {result.passwordStrength.strongHash}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#111111] border border-[#242424]">
                          <div className="text-[11px] text-[#888888]">Tidak Diketahui</div>
                          <div className="text-base font-mono font-bold text-[#CCCCCC] tabular-nums mt-0.5">
                            {result.passwordStrength.unknown}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {result.summary.leakedFields.length > 0 && (
                    <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
                      <h2 className="text-sm font-semibold text-white border-b border-[#262626] pb-2">
                        Atribut Data Terekspos (LeakCheck)
                      </h2>
                      <div className="text-xs font-mono text-[#E5E5E5] leading-relaxed">
                        {result.summary.leakedFields.join(' · ')}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* HudsonRock Infostealer Malware Hits */}
              {result.stealers.length > 0 && (
                <div className="bg-[#161616] border border-red-900/50 rounded-xl p-4 space-y-3">
                  <div className="border-b border-[#262626] pb-2.5 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-red-400 flex items-center gap-2">
                      <Terminal className="w-4 h-4" />
                      <span>Temuan Log Infostealer Dark Web (HudsonRock)</span>
                    </h2>
                    <span className="text-[11px] font-mono text-red-300 tabular-nums">
                      {result.stealers.length} KOMPROMI HOST
                    </span>
                  </div>

                  <div className="divide-y divide-[#242424] text-xs">
                    {result.stealers.map((st, idx) => (
                      <div key={idx} className="py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <div className="text-[#777777]">Perangkat &amp; OS</div>
                          <div className="font-mono font-semibold text-white mt-0.5">
                            {st.computerName}
                          </div>
                          <div className="text-[11px] text-[#888888]">{st.operatingSystem}</div>
                        </div>
                        <div>
                          <div className="text-[#777777]">Waktu Kompromi &amp; IP</div>
                          <div className="font-mono text-[#CCCCCC] tabular-nums mt-0.5">
                            {st.dateCompromised ? st.dateCompromised.slice(0, 10) : '-'}
                          </div>
                          <div className="text-[11px] font-mono text-[#888888]">{st.ip}</div>
                        </div>
                        <div>
                          <div className="text-[#777777]">Layanan Tercatat</div>
                          <div className="font-mono text-amber-400 tabular-nums mt-0.5">
                            {st.totalUserServices} user · {st.totalCorporateServices} corporate
                          </div>
                        </div>
                        <div>
                          <div className="text-[#777777]">Jejak Malware / AV</div>
                          <div className="font-mono text-[#AAAAAA] truncate mt-0.5">{st.malwarePath}</div>
                          {st.antiviruses.length > 0 && (
                            <div className="text-[11px] text-[#777777] truncate">
                              AV: {st.antiviruses.join(', ')}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Breaches List */}
              <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#262626] pb-3">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#7C3AED]" />
                    <h2 className="text-sm font-semibold text-white">
                      Riwayat Insiden Kebocoran ({filteredBreaches.length})
                    </h2>
                  </div>

                  {result.breaches.length > 0 && (
                    <div className="relative w-full sm:w-56">
                      <Search className="w-3.5 h-3.5 text-[#666666] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={breachFilter}
                        onChange={(e) => setBreachFilter(e.target.value)}
                        placeholder="Filter nama breach / data..."
                        className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#555555] outline-none"
                      />
                    </div>
                  )}
                </div>

                {filteredBreaches.length === 0 ? (
                  <div className="py-8 text-center space-y-1.5">
                    <ShieldCheck className="w-7 h-7 text-emerald-400 mx-auto" />
                    <div className="text-sm font-semibold text-white">
                      {result.breaches.length === 0
                        ? 'Tidak Ada Kebocoran Ditemukan'
                        : 'Tidak Ada Insiden yang Cocok dengan Filter'}
                    </div>
                    <p className="text-xs text-[#777777]">
                      {result.breaches.length === 0
                        ? 'Target tidak tercatat pada indeks XposedOrNot maupun LeakCheck saat pemindaian ini dijalankan.'
                        : 'Ubah kata kunci filter untuk melihat daftar kebocoran lainnya.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#222222] text-xs">
                    {filteredBreaches.map((b, idx) => (
                      <div key={`${b.name}-${idx}`} className="py-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">{b.name}</span>
                            <span className="text-[11px] font-mono text-[#888888]">
                              {b.domain !== '-' ? b.domain : b.industry}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#AAAAAA] tabular-nums">
                            {b.date} · {b.sourceEngine}
                            {b.records > 0 ? ` · ${b.records.toLocaleString('id-ID')} akun` : ''}
                          </div>
                        </div>

                        {b.exposedData.length > 0 && (
                          <div className="text-[11px] font-mono text-[#22D3EE]">
                            Data terekspos: {b.exposedData.join(', ')}
                          </div>
                        )}

                        {b.details && (
                          <p className="text-xs text-[#999999] leading-relaxed">{b.details}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : !loading ? (
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center space-y-2">
              <Radar className="w-8 h-8 text-[#7C3AED] mx-auto" />
              <div className="text-sm font-semibold text-white">
                Siap Memindai Indeks Kebocoran Dark Web
              </div>
              <p className="text-xs text-[#777777] max-w-md mx-auto">
                Masukkan email atau username target untuk memeriksa kebocoran kredensial, jenis data terekspos, dan log malware infostealer secara real-time.
              </p>
            </div>
          ) : null}
        </div>
      )}

      {/* TAB 2: K-ANONYMITY PASSWORD CHECK */}
      {tab === 'password' && (
        <div className="max-w-2xl space-y-5">
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <LockKeyhole className="w-4 h-4 text-[#22D3EE]" />
                <span>Pengecekan Password Bocor (Privasi K-Anonymity)</span>
              </h2>
              <p className="text-xs text-[#888888] mt-1 leading-relaxed">
                Password Anda di-hash menjadi SHA-1 di dalam browser. Hanya 5 karakter pertama hash yang dikirim ke API Pwned Passwords sehingga password asli tidak pernah meninggalkan perangkat Anda.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={pwdInput}
                  onChange={(e) => setPwdInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCheckPassword()}
                  placeholder="Masukkan password yang ingin diaudit..."
                  className="w-full bg-[#0E0E0E] border border-[#262626] focus:border-[#7C3AED] rounded-lg pl-4 pr-10 py-2.5 text-sm font-mono text-white placeholder-[#555555] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777777] hover:text-white cursor-pointer"
                  aria-label="Tampilkan atau sembunyikan password"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleCheckPassword}
                disabled={pwdLoading || !pwdInput}
                className="px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                {pwdLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
                <span>{pwdLoading ? 'Memeriksa...' : 'Audit Password'}</span>
              </button>
            </div>

            {pwdError && (
              <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{pwdError}</span>
              </div>
            )}

            {pwdResult && (
              <div
                className={`p-4 rounded-lg border text-xs space-y-1 ${
                  pwdResult.count > 0
                    ? 'bg-red-950/25 border-red-900/50 text-red-200'
                    : 'bg-emerald-950/25 border-emerald-900/50 text-emerald-200'
                }`}
              >
                <div className="font-bold text-sm flex items-center gap-2">
                  {pwdResult.count > 0 ? (
                    <>
                      <ShieldAlert className="w-4 h-4 text-red-400" />
                      <span>
                        Ditemukan {pwdResult.count.toLocaleString('id-ID')} kali dalam kebocoran dark web!
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span>Tidak ditemukan pada database kebocoran Pwned Passwords.</span>
                    </>
                  )}
                </div>
                <div className="font-mono text-[11px] opacity-80">
                  Prefix SHA-1 yang diperiksa: {pwdResult.prefix}*** (K-Anonymity Range API)
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
