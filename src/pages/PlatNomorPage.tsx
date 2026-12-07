import React, { useState } from 'react';
import {
  Car,
  Search,
  CheckCircle2,
  MapPin,
  Building2,
  ShieldCheck,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { PLAT_DATABASE } from '../data/referenceData';
import { addHistory } from '../utils/history';

interface LookupResult {
  code: string;
  number: string;
  suffix: string;
  wilayah: string;
  subArea: string | null;
  sub: string;
  provinsi: string;
  tipe: string;
  samsatPortal: string;
  valid: boolean;
}

function parseNrkb(input: string): LookupResult | null {
  const clean = input.trim().toUpperCase().replace(/\s+/g, ' ');
  const match = clean.match(/^([A-Z]{1,2})\s*([0-9]{1,4})?\s*([A-Z]{0,3})?$/);
  if (!match) return null;

  const code = match[1];
  const number = match[2] || '';
  const suffix = match[3] || '';
  const found = PLAT_DATABASE[code];

  const numVal = parseInt(number, 10);
  let tipe = 'Format kode wilayah saja (tambahkan angka & huruf belakang untuk klasifikasi jenis)';
  if (!Number.isNaN(numVal)) {
    if (numVal >= 1 && numVal <= 1999) tipe = 'Mobil Penumpang (Alokasi Seri 1–1999)';
    else if (numVal >= 2000 && numVal <= 6999) tipe = 'Sepeda Motor (Alokasi Seri 2000–6999)';
    else if (numVal >= 7000 && numVal <= 7999) tipe = 'Bus / Kendaraan Penumpang Besar (Seri 7000–7999)';
    else if (numVal >= 8000 && numVal <= 8999) tipe = 'Mobil Barang / Truk / Pikap (Seri 8000–8999)';
    else if (numVal >= 9000 && numVal <= 9999) tipe = 'Kendaraan Angkutan / Pengangkut Khusus (Seri 9000–9999)';
  }

  if (!found) {
    return {
      code,
      number,
      suffix,
      wilayah: 'Kode huruf depan tidak terdaftar dalam standar NRKB wilayah sipil Polri',
      subArea: null,
      sub: 'Tidak Teridentifikasi',
      provinsi: 'Nasional / Khusus',
      tipe,
      samsatPortal: 'https://info.dipendajatim.go.id/',
      valid: false,
    };
  }

  const firstSuffixChar = suffix.charAt(0);
  const subArea = found.suffixMap && firstSuffixChar ? found.suffixMap[firstSuffixChar] || null : null;

  return {
    code,
    number,
    suffix,
    wilayah: found.wilayah,
    subArea,
    sub: found.sub,
    provinsi: found.provinsi,
    tipe,
    samsatPortal: found.samsatPortal,
    valid: true,
  };
}

export const PlatNomorPage: React.FC = () => {
  const [platInput, setPlatInput] = useState('N 1234 AB');
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(() => parseNrkb('N 1234 AB'));
  const [formatError, setFormatError] = useState<string | null>(null);

  const handleLookup = (val?: string) => {
    const target = (val ?? platInput).trim().toUpperCase();
    if (!target) return;
    const res = parseNrkb(target);
    if (!res) {
      setFormatError('Format plat tidak valid. Contoh: N 1234 AB, B 1234 SZZ, D 4567 ABC');
      setLookupResult(null);
      return;
    }
    setFormatError(null);
    setLookupResult(res);
    addHistory(target, 'Cek Plat Nomor', res.valid ? res.subArea || res.provinsi : 'KODE TIDAK DIKENAL');
  };

  const samplePlates = ['N 1234 AB', 'B 1945 SZZ', 'D 4567 UAA', 'AB 8888 XY', 'L 1001 WP', 'DK 2345 BC', 'BK 7777 AA'];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-[#262626] pb-4">
        <span className="text-[11px] font-mono font-bold tracking-wider text-[#7C3AED] uppercase">
          INDONESIA
        </span>
        <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">
          Cek plat nomor (NRKB Polri)
        </h1>
        <p className="text-xs text-[#888888] mt-1">
          Dekoder kode wilayah, sub-seri huruf belakang kabupaten/kota, alokasi jenis kendaraan, dan tautan E-Samsat resmi provinsi.
        </p>
      </div>

      {/* Input Form */}
      <div className="bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4">
        <label className="text-xs font-semibold text-[#CCCCCC]">
          Masukkan Nomor Registrasi Kendaraan Bermotor (NRKB)
        </label>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Car className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
            <input
              type="text"
              value={platInput}
              onChange={(e) => setPlatInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
              placeholder="Contoh: N 1234 AB"
              className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] focus:outline-none rounded-lg pl-11 pr-4 py-3 text-base font-mono font-bold text-white tracking-wider placeholder-[#555555]"
            />
          </div>

          <button
            onClick={() => handleLookup()}
            className="flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm transition-colors cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>Analisis NRKB</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-[#777777]">Contoh:</span>
          {samplePlates.map((sample) => (
            <button
              key={sample}
              onClick={() => {
                setPlatInput(sample);
                handleLookup(sample);
              }}
              className="px-2.5 py-1 rounded bg-[#1C1C1C] hover:bg-[#252525] border border-[#262626] text-xs font-mono text-[#AAAAAA] hover:text-white transition-colors cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {formatError && (
        <div className="p-3 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{formatError}</span>
        </div>
      )}

      {/* Result */}
      {lookupResult && (
        <div className="bg-[#161616] border border-[#262626] rounded-xl overflow-hidden">
          <div className="bg-[#111111] p-5 border-b border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="bg-black border-2 border-white/90 rounded-md px-4 py-2 flex flex-col items-center">
                <div className="text-xl sm:text-2xl font-black font-mono tracking-widest text-white">
                  {lookupResult.code} {lookupResult.number} {lookupResult.suffix}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-mono text-[#7C3AED] uppercase font-bold">
                  KODE WILAYAH: [{lookupResult.code}]
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  {lookupResult.subArea ? `${lookupResult.subArea} — ${lookupResult.provinsi}` : lookupResult.provinsi}
                </h3>
                <p
                  className={`text-xs font-medium flex items-center gap-1.5 mt-1 ${
                    lookupResult.valid ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {lookupResult.valid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                  <span>
                    {lookupResult.valid
                      ? 'Kode Wilayah Valid (Standar NRKB Polri)'
                      : 'Kode Wilayah Tidak Dikenali'}
                  </span>
                </p>
              </div>
            </div>

            <div className="text-right sm:border-l sm:border-[#262626] sm:pl-4">
              <span className="text-[10px] text-[#777777] uppercase font-mono">Sub-Karesidenan / Polda</span>
              <div className="text-sm font-bold text-white font-mono mt-0.5">{lookupResult.sub}</div>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-lg bg-[#121212] border border-[#242424] space-y-1">
              <div className="flex items-center gap-2 text-xs text-[#888888]">
                <MapPin className="w-4 h-4 text-[#7C3AED]" />
                <span className="font-semibold text-[#CCCCCC]">Cakupan Wilayah Kode [{lookupResult.code}]</span>
              </div>
              <div className="text-sm font-semibold text-white pt-1">{lookupResult.wilayah}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#121212] border border-[#242424] space-y-1">
              <div className="flex items-center gap-2 text-xs text-[#888888]">
                <Building2 className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold text-[#CCCCCC]">Identifikasi Huruf Belakang</span>
              </div>
              <div className="text-sm font-semibold text-white pt-1">
                {lookupResult.subArea
                  ? `Seri "${lookupResult.suffix.charAt(0)}" -> ${lookupResult.subArea}`
                  : 'Cek portal Bapenda provinsi untuk rincian Samsat'}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#121212] border border-[#242424] space-y-1">
              <div className="flex items-center gap-2 text-xs text-[#888888]">
                <Car className="w-4 h-4 text-amber-400" />
                <span className="font-semibold text-[#CCCCCC]">Alokasi Nomor Seri</span>
              </div>
              <div className="text-sm font-semibold text-white pt-1">{lookupResult.tipe}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#121212] border border-[#242424] space-y-1">
              <div className="flex items-center gap-2 text-xs text-[#888888]">
                <ShieldCheck className="w-4 h-4 text-[#7C3AED]" />
                <span className="font-semibold text-[#CCCCCC]">Cek Pajak & Info PKB Resmi</span>
              </div>
              <div className="pt-1">
                <a
                  href={lookupResult.samsatPortal}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C3AED] hover:text-[#A78BFA]"
                >
                  <span>Buka Portal E-Samsat {lookupResult.provinsi}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
