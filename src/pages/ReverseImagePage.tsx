import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScanSearch,
  Upload,
  Globe,
  Image as ImageIcon,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  Fingerprint,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { fetchApiJson } from '../utils/api';
import { addHistory } from '../utils/history';

interface WikimediaMatch {
  title: string;
  url: string | null;
  imageUrl: string | null;
  mime: string | null;
  width: number | null;
  height: number | null;
  user: string | null;
  timestamp: string | null;
}

interface EngineLink {
  name: string;
  url: string;
  note: string;
}

interface UrlInspectResult {
  mode: 'URL_INSPECT';
  imageUrl: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  sha1: string;
  wikimediaMatches: WikimediaMatch[];
  engines: EngineLink[];
  checkedAt: string;
}

interface LocalImageAnalysis {
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  width: number;
  height: number;
  sha256: string;
  sha1: string;
  dHash: string;
  palette: string[];
  wikimediaMatches: WikimediaMatch[];
}

function getSafeExternalHref(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.toString();
  } catch {
    // ignore invalid URL
  }
  return null;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 2)} ${sizes[i]}`;
}

function bufferToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function computePerceptualDHashAndPalette(
  objectUrl: string
): Promise<{ width: number; height: number; dHash: string; palette: string[] }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 9;
        canvas.height = 8;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ width, height, dHash: '-', palette: [] });
          return;
        }
        ctx.drawImage(img, 0, 0, 9, 8);
        const data = ctx.getImageData(0, 0, 9, 8).data;

        let bits = '';
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            const idxL = (y * 9 + x) * 4;
            const idxR = (y * 9 + x + 1) * 4;
            const lumL = 0.299 * data[idxL] + 0.587 * data[idxL + 1] + 0.114 * data[idxL + 2];
            const lumR = 0.299 * data[idxR] + 0.587 * data[idxR + 1] + 0.114 * data[idxR + 2];
            bits += lumL > lumR ? '1' : '0';
          }
        }
        let dHash = '';
        for (let i = 0; i < 64; i += 4) {
          dHash += parseInt(bits.slice(i, i + 4), 2).toString(16);
        }

        // Sample 4 quantized palette colors from 4x4 grid
        const pCanvas = document.createElement('canvas');
        pCanvas.width = 4;
        pCanvas.height = 4;
        const pCtx = pCanvas.getContext('2d');
        const colors: string[] = [];
        if (pCtx) {
          pCtx.drawImage(img, 0, 0, 4, 4);
          const pData = pCtx.getImageData(0, 0, 4, 4).data;
          const seen = new Set<string>();
          for (let i = 0; i < pData.length && colors.length < 5; i += 4) {
            const hex =
              '#' +
              [pData[i], pData[i + 1], pData[i + 2]]
                .map((v) => v.toString(16).padStart(2, '0'))
                .join('');
            if (!seen.has(hex)) {
              seen.add(hex);
              colors.push(hex);
            }
          }
        }

        resolve({ width, height, dHash: dHash.toUpperCase(), palette: colors });
      } catch {
        resolve({ width, height, dHash: '-', palette: [] });
      }
    };
    img.onerror = () => resolve({ width: 0, height: 0, dHash: '-', palette: [] });
    img.src = objectUrl;
  });
}

export const ReverseImagePage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [tab, setTab] = useState<'url' | 'upload'>('url');
  const [urlInput, setUrlInput] = useState(
    'https://upload.wikimedia.org/wikipedia/commons/3/3a/Cat03.jpg'
  );
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlResult, setUrlResult] = useState<UrlInspectResult | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localResult, setLocalResult] = useState<LocalImageAnalysis | null>(null);

  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const copyValue = (val: string, label: string) => {
    navigator.clipboard.writeText(val);
    setCopiedHash(label);
    window.setTimeout(() => setCopiedHash(null), 1800);
  };

  const handleInspectUrl = async (overrideUrl?: string) => {
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) return;
    if (overrideUrl) setUrlInput(overrideUrl);

    setUrlLoading(true);
    setUrlError(null);
    try {
      const data = await fetchApiJson<UrlInspectResult>(
        `/api/osint/reverse-image?url=${encodeURIComponent(target)}`
      );
      setUrlResult(data);
      addHistory(target.slice(0, 60), 'Reverse Image Search', `SHA-256 ${data.sha256.slice(0, 10)}`);
    } catch (err: any) {
      setUrlError(err?.message || 'Gagal menganalisis URL gambar.');
      setUrlResult(null);
    } finally {
      setUrlLoading(false);
    }
  };

  const handleLocalFile = useCallback(async (file: File) => {
    setLocalError(null);
    if (!file.type.startsWith('image/')) {
      setLocalError('Harap pilih file gambar yang valid (JPG, PNG, WebP, GIF).');
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setLocalError('Ukuran gambar melebihi batas 30 MB.');
      return;
    }

    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const objUrl = URL.createObjectURL(file);
    previewUrlRef.current = objUrl;
    setLocalPreviewUrl(objUrl);
    setLocalLoading(true);
    setLocalResult(null);

    try {
      const arrayBuf = await file.arrayBuffer();
      const [sha256Buf, sha1Buf, visual] = await Promise.all([
        crypto.subtle.digest('SHA-256', arrayBuf),
        crypto.subtle.digest('SHA-1', arrayBuf),
        computePerceptualDHashAndPalette(objUrl),
      ]);

      const sha256 = bufferToHex(sha256Buf);
      const sha1 = bufferToHex(sha1Buf);

      let wikimediaMatches: WikimediaMatch[] = [];
      try {
        const res = await fetchApiJson<{ wikimediaMatches: WikimediaMatch[] }>(
          `/api/osint/reverse-image?sha1=${encodeURIComponent(sha1)}`
        );
        wikimediaMatches = res.wikimediaMatches || [];
      } catch {
        // Wikimedia lookup optional
      }

      setLocalResult({
        fileName: file.name,
        fileSizeBytes: file.size,
        fileType: file.type || 'image/*',
        width: visual.width,
        height: visual.height,
        sha256,
        sha1,
        dHash: visual.dHash,
        palette: visual.palette,
        wikimediaMatches,
      });
      addHistory(file.name, 'Reverse Image Hash', `dHash ${visual.dHash}`);
    } catch (err: any) {
      setLocalError(err?.message || 'Gagal menghitung fingerprint gambar.');
    } finally {
      setLocalLoading(false);
    }
  }, []);

  const resetLocal = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setLocalPreviewUrl(null);
    setLocalResult(null);
    setLocalError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#262626] pb-4">
        <div>
          <div className="text-xs font-mono text-[#7C3AED]">OSINT Visual · Pencarian Gambar Balik</div>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">
            Reverse Image Search &amp; Fingerprint
          </h1>
          <p className="text-xs text-[#888888] mt-1 max-w-2xl">
            Lacak sumber asli gambar secara langsung via URL (Google Lens, Yandex, Bing, TinEye, SauceNAO) atau hitung sidik jari kriptografis (SHA-256/SHA-1), perceptual dHash, dan pencocokan Wikimedia Commons dari file lokal.
          </p>
        </div>

        {/* Mode Segmented Toggle */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#141414] border border-[#262626] self-start">
          <button
            type="button"
            onClick={() => setTab('url')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'url' ? 'bg-[#7C3AED] text-white' : 'text-[#888888] hover:text-white'
            }`}
          >
            Cari via URL Gambar
          </button>
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'upload' ? 'bg-[#7C3AED] text-white' : 'text-[#888888] hover:text-white'
            }`}
          >
            Upload File &amp; Hash
          </button>
        </div>
      </div>

      {/* TAB 1: URL IMAGE SEARCH */}
      {tab === 'url' && (
        <div className="space-y-5">
          <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Globe className="w-4 h-4 text-[#666666] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleInspectUrl()}
                  placeholder="https://contoh.com/foto-target.jpg"
                  className="w-full bg-[#0E0E0E] border border-[#262626] focus:border-[#7C3AED] rounded-lg pl-10 pr-4 py-2.5 text-sm font-mono text-white placeholder-[#555555] outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => handleInspectUrl()}
                disabled={urlLoading || !urlInput.trim()}
                className="px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                {urlLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
                <span>{urlLoading ? 'Memeriksa...' : 'Analisis & Cari'}</span>
              </button>
            </div>
          </div>

          {urlError && (
            <div className="p-3.5 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{urlError}</span>
            </div>
          )}

          {urlResult ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Preview & Crypto Hashes */}
              <div className="lg:col-span-5 bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-4">
                <div className="rounded-lg overflow-hidden bg-[#0B0B0D] border border-[#242424] flex items-center justify-center max-h-[260px]">
                  <img
                    src={urlResult.imageUrl}
                    alt="Target Reverse Image"
                    referrerPolicy="no-referrer"
                    className="max-h-[260px] w-auto object-contain"
                  />
                </div>

                <div className="divide-y divide-[#222222] text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#888888]">Tipe &amp; Ukuran</span>
                    <span className="font-mono text-white tabular-nums">
                      {urlResult.contentType} · {formatBytes(urlResult.sizeBytes)}
                    </span>
                  </div>
                  <div className="py-2 space-y-1">
                    <div className="flex items-center justify-between text-[#888888]">
                      <span>SHA-256</span>
                      <button
                        type="button"
                        onClick={() => copyValue(urlResult.sha256, 'sha256')}
                        className="text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedHash === 'sha256' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedHash === 'sha256' ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    </div>
                    <div className="font-mono text-[11px] text-[#CCCCCC] break-all tabular-nums">
                      {urlResult.sha256}
                    </div>
                  </div>
                  <div className="py-2 space-y-1">
                    <div className="flex items-center justify-between text-[#888888]">
                      <span>SHA-1</span>
                      <button
                        type="button"
                        onClick={() => copyValue(urlResult.sha1, 'sha1')}
                        className="text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedHash === 'sha1' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedHash === 'sha1' ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    </div>
                    <div className="font-mono text-[11px] text-[#CCCCCC] break-all tabular-nums">
                      {urlResult.sha1}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Multi-Engine Launchers & Wikimedia Exact Matches */}
              <div className="lg:col-span-7 space-y-5">
                <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
                  <div className="border-b border-[#262626] pb-2.5 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-white">Mesin Pencari Gambar Balik (Real-Time)</h2>
                    <span className="text-[11px] font-mono text-[#888888]">6 ENGINE</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {urlResult.engines.map((eng) => {
                      const href = getSafeExternalHref(eng.url);
                      if (!href) return null;
                      return (
                        <a
                          key={eng.name}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-3 rounded-lg bg-[#111111] hover:bg-[#1C1C22] border border-[#242424] hover:border-[#7C3AED]/50 flex items-center justify-between gap-2 transition-colors group"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white group-hover:text-[#A78BFA]">
                              {eng.name}
                            </div>
                            <div className="text-[11px] text-[#777777] truncate">{eng.note}</div>
                          </div>
                          <ExternalLink className="w-4 h-4 text-[#22D3EE] shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
                  <div className="border-b border-[#262626] pb-2.5 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-white">
                      Kecocokan Arsip Wikimedia Commons (SHA-1)
                    </h2>
                    <span className="text-[11px] font-mono text-[#888888] tabular-nums">
                      {urlResult.wikimediaMatches.length} hasil
                    </span>
                  </div>

                  {urlResult.wikimediaMatches.length === 0 ? (
                    <div className="py-4 text-xs text-[#777777]">
                      Tidak ditemukan kecocokan hash biner identik di repositori Wikimedia Commons. Gunakan mesin pencari visual di atas untuk pelacakan kemiripan objek/wajah.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#222222] text-xs">
                      {urlResult.wikimediaMatches.map((m, i) => {
                        const safeUrl = getSafeExternalHref(m.url);
                        return (
                          <div key={i} className="py-2.5 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="font-semibold text-emerald-400 flex items-center gap-1.5 truncate">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{m.title}</span>
                              </div>
                              <div className="text-[11px] text-[#888888] font-mono tabular-nums mt-0.5">
                                {m.width}×{m.height} · Pengunggah: {m.user || '-'} ·{' '}
                                {m.timestamp ? m.timestamp.slice(0, 10) : '-'}
                              </div>
                            </div>
                            {safeUrl && (
                              <a
                                href={safeUrl}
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
                  )}
                </div>
              </div>
            </div>
          ) : !urlLoading ? (
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center space-y-2">
              <ScanSearch className="w-8 h-8 text-[#7C3AED] mx-auto" />
              <div className="text-sm font-semibold text-white">Siap Melacak Sumber Gambar via URL</div>
              <p className="text-xs text-[#777777] max-w-md mx-auto">
                Tempelkan URL gambar publik di atas lalu klik <span className="text-white font-semibold">Analisis &amp; Cari</span> untuk menghitung hash kriptografis serta menyiapkan tautan Google Lens, Yandex, Bing, dan TinEye.
              </p>
            </div>
          ) : null}
        </div>
      )}

      {/* TAB 2: LOCAL UPLOAD & FINGERPRINT */}
      {tab === 'upload' && (
        <div className="space-y-5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleLocalFile(f);
            }}
            className="hidden"
          />

          {!localPreviewUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleLocalFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-[#22D3EE] bg-[#22D3EE]/5'
                  : 'border-[#2E2E2E] bg-[#141414] hover:border-[#7C3AED]/70'
              }`}
            >
              <Upload className="w-8 h-8 text-[#7C3AED] mx-auto mb-3" />
              <div className="text-sm font-semibold text-white">
                Seret &amp; Lepaskan Foto untuk Dihitung Fingerprint-nya
              </div>
              <p className="text-xs text-[#888888] mt-1 max-w-md mx-auto">
                File Anda tidak diunggah ke server pihak ketiga. Browser menghitung SHA-256, SHA-1, Perceptual dHash, dan memeriksa kecocokan SHA-1 di arsip Wikimedia Commons.
              </p>
              <div className="mt-4">
                <span className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap">
                  <ImageIcon className="w-4 h-4" />
                  <span>Pilih Gambar Lokal</span>
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-5 bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#262626]">
                  <span className="text-xs font-semibold text-white truncate">
                    {localResult?.fileName || 'Memproses gambar...'}
                  </span>
                  <button
                    type="button"
                    onClick={resetLocal}
                    className="px-2.5 py-1 rounded bg-[#101010] hover:bg-[#1E1E1E] border border-[#262626] text-[11px] text-[#CCCCCC] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3 h-3 text-red-400" />
                    <span>Ganti</span>
                  </button>
                </div>

                <div className="rounded-lg overflow-hidden bg-[#0B0B0D] border border-[#242424] flex items-center justify-center max-h-[260px]">
                  <img
                    src={localPreviewUrl}
                    alt="Preview Gambar Lokal"
                    className="max-h-[260px] w-auto object-contain"
                  />
                </div>

                {localResult && localResult.palette.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-[#888888]">Palet Warna Dominan</div>
                    <div className="flex items-center gap-2">
                      {localResult.palette.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => copyValue(hex, hex)}
                          title={`Salin ${hex}`}
                          className="flex-1 h-7 rounded border border-[#2D2D2D] cursor-pointer"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 space-y-5">
                {localLoading ? (
                  <div className="bg-[#161616] border border-[#262626] rounded-xl p-10 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#7C3AED] mx-auto" />
                    <div className="text-xs text-[#888888] mt-2">
                      Menghitung SHA-256, SHA-1, dan dHash...
                    </div>
                  </div>
                ) : localResult ? (
                  <>
                    <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
                      <div className="border-b border-[#262626] pb-2.5 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                          <Fingerprint className="w-4 h-4 text-[#22D3EE]" />
                          <span>Fingerprint &amp; Hash Biner</span>
                        </h2>
                        <span className="text-[11px] font-mono text-[#888888] tabular-nums">
                          {localResult.width}×{localResult.height} px · {formatBytes(localResult.fileSizeBytes)}
                        </span>
                      </div>

                      <div className="divide-y divide-[#222222] text-xs">
                        <div className="py-2.5 flex items-center justify-between gap-2">
                          <span className="text-[#888888]">Perceptual dHash (64-bit)</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#22D3EE] tabular-nums">
                              {localResult.dHash}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyValue(localResult.dHash, 'dhash')}
                              className="text-[#888888] hover:text-white cursor-pointer"
                            >
                              {copiedHash === 'dhash' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>

                        <div className="py-2.5 space-y-1">
                          <div className="flex items-center justify-between text-[#888888]">
                            <span>SHA-256</span>
                            <button
                              type="button"
                              onClick={() => copyValue(localResult.sha256, 'l-sha256')}
                              className="text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              {copiedHash === 'l-sha256' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedHash === 'l-sha256' ? 'Tersalin' : 'Salin'}</span>
                            </button>
                          </div>
                          <div className="font-mono text-[11px] text-[#CCCCCC] break-all tabular-nums">
                            {localResult.sha256}
                          </div>
                        </div>

                        <div className="py-2.5 space-y-1">
                          <div className="flex items-center justify-between text-[#888888]">
                            <span>SHA-1</span>
                            <button
                              type="button"
                              onClick={() => copyValue(localResult.sha1, 'l-sha1')}
                              className="text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              {copiedHash === 'l-sha1' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedHash === 'l-sha1' ? 'Tersalin' : 'Salin'}</span>
                            </button>
                          </div>
                          <div className="font-mono text-[11px] text-[#CCCCCC] break-all tabular-nums">
                            {localResult.sha1}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Wikimedia SHA-1 Result & Direct Upload Portals */}
                    <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
                      <h3 className="text-sm font-semibold text-white border-b border-[#262626] pb-2.5">
                        Pelacakan Lanjutan (Wikimedia &amp; Portal Upload Langsung)
                      </h3>

                      {localResult.wikimediaMatches.length > 0 ? (
                        <div className="space-y-2 text-xs">
                          {localResult.wikimediaMatches.map((m, i) => {
                            const href = getSafeExternalHref(m.url);
                            return (
                              <div
                                key={i}
                                className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-900/40 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-emerald-400 truncate">
                                    Ditemukan di Wikimedia: {m.title}
                                  </div>
                                  <div className="text-[11px] text-[#888888] font-mono">
                                    Pengunggah: {m.user || '-'}
                                  </div>
                                </div>
                                {href && (
                                  <a
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#22D3EE] hover:underline flex items-center gap-1 shrink-0"
                                  >
                                    <span>Buka</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-xs text-[#888888]">
                          Tidak ditemukan hash SHA-1 identik di Wikimedia Commons. Buka portal resmi berikut untuk mengunggah foto Anda langsung secara privat:
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {[
                          { name: 'Google Images (Upload)', url: 'https://images.google.com/' },
                          { name: 'Yandex Images (Upload)', url: 'https://yandex.com/images/' },
                          { name: 'TinEye (Upload)', url: 'https://tineye.com/' },
                          {
                            name: 'Cari SHA-256 di Google',
                            url: `https://www.google.com/search?q=${encodeURIComponent(`"${localResult.sha256}"`)}`,
                          },
                        ].map((portal) => (
                          <a
                            key={portal.name}
                            href={portal.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2.5 rounded-lg bg-[#111111] hover:bg-[#1C1C22] border border-[#242424] text-xs text-white flex items-center justify-between"
                          >
                            <span>{portal.name}</span>
                            <ExternalLink className="w-3.5 h-3.5 text-[#22D3EE]" />
                          </a>
                        ))}
                      </div>
                    </div>
                  </>
                ) : null}

                {localError && (
                  <div className="p-3.5 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{localError}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
