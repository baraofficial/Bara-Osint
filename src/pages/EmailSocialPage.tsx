import React, { useState } from 'react';
import {
  AtSign,
  Search,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Download,
  Loader2,
  AlertCircle,
  Mail,
  Link2,
  UserCheck,
} from 'lucide-react';
import { fetchApiJson } from '../utils/api';
import { addHistory } from '../utils/history';

interface SocialMatchItem {
  platform: string;
  found: boolean;
  matchType?: string;
  displayName?: string;
  url: string | null;
  details: string;
  avatar?: string | null;
}

interface LinkedAccountItem {
  platform: string;
  username: string;
  url: string;
}

interface EmailSocialResponse {
  email: string;
  localPart: string;
  domain: string;
  md5Hash: string;
  mailProvider: string;
  hasMx: boolean;
  mx: Array<{ exchange: string; priority: number }>;
  summary: {
    displayName: string;
    avatarUrl: string | null;
    location: string | null;
    bio: string | null;
    directFoundCount: number;
    directTotalCount: number;
    pivotFoundCount: number;
    pivotTotalCount: number;
  };
  linkedAccounts: LinkedAccountItem[];
  directMatches: SocialMatchItem[];
  handlePivots: SocialMatchItem[];
  searchedAt: string;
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

export const EmailSocialPage: React.FC = () => {
  const [emailInput, setEmailInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EmailSocialResponse | null>(null);

  const handleSearch = async (overrideEmail?: string) => {
    const target = (overrideEmail ?? emailInput).trim();
    if (!target) return;
    if (overrideEmail) setEmailInput(overrideEmail);

    setLoading(true);
    setError(null);
    try {
      const data = await fetchApiJson<EmailSocialResponse>(
        `/api/osint/email-social?target=${encodeURIComponent(target)}`
      );
      setResult(data);
      addHistory(
        target,
        'Email to Social',
        `${data.summary.directFoundCount} EMAIL • ${data.summary.pivotFoundCount} PIVOT`
      );
    } catch (err: any) {
      setError(err?.message || 'Gagal melacak akun sosial dari email.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleExportJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `email-social-${result.localPart}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[#262626] pb-4">
        <div className="text-xs font-mono text-[#7C3AED]">OSINT Identitas · Penelusuran Akun</div>
        <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">
          Email to Social Finder
        </h1>
        <p className="text-xs text-[#888888] mt-1 max-w-2xl">
          Lacak keterkaitan alamat email dengan profil publik (Gravatar, GitHub Email Search, Duolingo, Proton/OpenPGP/Ubuntu Keyserver), deteksi penyedia mail MX, serta pivot username otomatis ke GitLab, Dev.to, Keybase, Chess.com, dan Lichess.
        </p>
      </div>

      {/* Input Form */}
      <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <AtSign className="w-4 h-4 text-[#666666] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="nama.target@domain.com"
              className="w-full bg-[#0E0E0E] border border-[#262626] focus:border-[#7C3AED] rounded-lg pl-10 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => handleSearch()}
            disabled={loading || !emailInput.trim()}
            className="px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{loading ? 'Melacak...' : 'Cari Akun Sosial'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#777777]">
          <span>Contoh target:</span>
          {['torvalds@linux-foundation.org', 'info@bmkg.go.id'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => handleSearch(sample)}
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
          {/* Summary Profile & Mail Provider */}
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              {result.summary.avatarUrl ? (
                <img
                  src={result.summary.avatarUrl}
                  alt={result.summary.displayName}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-xl border border-[#7C3AED]/60 object-cover bg-[#0F0F0F] shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-[#201638] border border-[#7C3AED]/60 flex items-center justify-center text-lg font-bold text-[#A78BFA] shrink-0 uppercase">
                  {result.localPart.slice(0, 2)}
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="text-base font-bold text-white truncate">
                  {result.summary.displayName}
                </div>
                <div className="text-xs font-mono text-[#22D3EE] truncate">{result.email}</div>
                <div className="text-xs text-[#888888] flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-[#7C3AED]" />
                    {result.mailProvider}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {result.summary.directFoundCount}/{result.summary.directTotalCount} Email Match
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {result.summary.pivotFoundCount}/{result.summary.pivotTotalCount} Handle Pivot
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportJson}
              className="px-4 py-2 rounded-lg bg-[#101010] hover:bg-[#1C1C22] border border-[#22D3EE]/50 text-[#22D3EE] text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start md:self-auto whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>

          {/* Gravatar Linked Social Accounts (if any) */}
          {result.linkedAccounts.length > 0 && (
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
              <div className="border-b border-[#262626] pb-2.5 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#22D3EE]" />
                <h2 className="text-sm font-semibold text-white">
                  Akun Tertaut Terverifikasi di Gravatar ({result.linkedAccounts.length})
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {result.linkedAccounts.map((acc, i) => {
                  const href = getSafeExternalHref(acc.url);
                  if (!href) return null;
                  return (
                    <a
                      key={i}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-lg bg-[#111111] hover:bg-[#1C1C22] border border-emerald-900/40 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-emerald-400 capitalize truncate">
                          {acc.platform}
                        </div>
                        <div className="text-[11px] font-mono text-[#CCCCCC] truncate">
                          {acc.username || href}
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* Two Columns: Direct Email Matches vs Username Handle Pivots */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Direct Email Checks */}
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
              <div className="border-b border-[#262626] pb-2.5 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <span>Pencocokan Email Langsung</span>
                </h2>
                <span className="text-[11px] font-mono text-[#888888] tabular-nums">
                  {result.summary.directFoundCount}/{result.summary.directTotalCount} Ditemukan
                </span>
              </div>

              <div className="space-y-2">
                {result.directMatches.map((item) => {
                  const href = getSafeExternalHref(item.url);
                  return (
                    <div
                      key={item.platform}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-3 text-xs ${
                        item.found
                          ? 'bg-emerald-950/15 border-emerald-900/40'
                          : 'bg-[#111111] border-[#222222] opacity-75'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.found ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[#555555] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{item.platform}</div>
                          <div className="text-[11px] text-[#888888] truncate">{item.details}</div>
                        </div>
                      </div>
                      {item.found && href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#22D3EE] hover:underline font-mono text-[11px] flex items-center gap-1 shrink-0"
                        >
                          <span>Buka</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Username Handle Pivot */}
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
              <div className="border-b border-[#262626] pb-2.5 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Pivot Handle (@{result.localPart})
                  </h2>
                  <p className="text-[11px] text-[#777777]">
                    Pengecekan username berbasis awalan email pada platform developer &amp; publik.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-[#888888] tabular-nums shrink-0">
                  {result.summary.pivotFoundCount}/{result.summary.pivotTotalCount} Aktif
                </span>
              </div>

              <div className="space-y-2">
                {result.handlePivots.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#777777]">
                    Awalan email tidak memenuhi format handle standar untuk pivot otomatis.
                  </div>
                ) : (
                  result.handlePivots.map((item) => {
                    const href = getSafeExternalHref(item.url);
                    return (
                      <div
                        key={item.platform}
                        className={`p-3 rounded-lg border flex items-center justify-between gap-3 text-xs ${
                          item.found
                            ? 'bg-[#7C3AED]/10 border-[#7C3AED]/40'
                            : 'bg-[#111111] border-[#222222] opacity-75'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.found ? (
                            <CheckCircle2 className="w-4 h-4 text-[#A78BFA] shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-[#555555] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">{item.platform}</div>
                            <div className="text-[11px] text-[#888888] truncate">{item.details}</div>
                          </div>
                        </div>
                        {item.found && href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#22D3EE] hover:underline font-mono text-[11px] flex items-center gap-1 shrink-0"
                          >
                            <span>Buka</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      ) : !loading ? (
        <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center space-y-2">
          <AtSign className="w-8 h-8 text-[#7C3AED] mx-auto" />
          <div className="text-sm font-semibold text-white">Siap Melacak Jejak Sosial Email</div>
          <p className="text-xs text-[#777777] max-w-md mx-auto">
            Masukkan alamat email target lalu klik <span className="text-white font-semibold">Cari Akun Sosial</span> untuk memeriksa kecocokan email publik, kunci PGP, dan pivot handle.
          </p>
        </div>
      ) : null}
    </div>
  );
};
