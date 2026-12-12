import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  Upload,
  Image as ImageIcon,
  FileText,
  Calendar,
  Clock,
  Camera,
  Smartphone,
  MapPin,
  ShieldCheck,
  Download,
  Eraser,
  Copy,
  Check,
  ExternalLink,
  Search,
  AlertCircle,
  Loader2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { addHistory } from '../utils/history';

declare global {
  interface Window {
    EXIF?: {
      getData: (img: any, callback: (this: any) => void) => boolean;
      getAllTags: (img: any) => Record<string, any>;
      getTag: (img: any, tag: string) => any;
      readFromBinaryFile?: (buffer: ArrayBuffer) => Record<string, any>;
    };
  }
}

interface GpsCoordinates {
  lat: number;
  lng: number;
  latRef: string;
  lngRef: string;
  latDms: string;
  lngDms: string;
  altitude: string | null;
  gpsTimestamp: string | null;
}

interface ExtractedMetadata {
  fileName: string;
  fileSizeBytes: number;
  fileSizeFormatted: string;
  fileType: string;
  width: number;
  height: number;
  lastModified: string;
  dateTaken: string | null;
  dateTakenFormatted: string | null;
  timeTaken: string | null;
  make: string | null;
  model: string | null;
  software: string | null;
  gps: GpsCoordinates | null;
  allTags: Array<{ key: string; value: string }>;
  pngChunks: Array<{ key: string; value: string }>;
  rawTagCount: number;
}

interface CleanPhotoResult {
  blob: Blob;
  url: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  verifiedTagCount: number;
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const HAS_VALID_MAPS_KEY =
  Boolean(GOOGLE_MAPS_API_KEY) && GOOGLE_MAPS_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY';

let exifLoaderPromise: Promise<void> | null = null;

function loadExifJsFromCdn(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.EXIF?.getData) return Promise.resolve();
  if (exifLoaderPromise) return exifLoaderPromise;

  const loadScript = (src: string) =>
    new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => {
        if (window.EXIF?.getData) resolve();
        else reject(new Error('Library exif-js tidak merespons setelah dimuat.'));
      };
      script.onerror = () => reject(new Error(`Gagal memuat ${src}`));
      document.head.appendChild(script);
    });

  exifLoaderPromise = loadScript(
    'https://cdn.jsdelivr.net/npm/exif-js@2.3.0/exif.min.js'
  ).catch(() =>
    loadScript('https://cdnjs.cloudflare.com/ajax/libs/exif-js/2.3.0/exif.min.js')
  );

  return exifLoaderPromise;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(i === 0 ? 0 : 2)} ${sizes[i]}`;
}

function toNumeric(val: any): number {
  if (val === null || val === undefined) return NaN;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && 'numerator' in val && 'denominator' in val) {
    const num = Number(val.numerator);
    const den = Number(val.denominator);
    return den ? num / den : 0;
  }
  return Number(val);
}

function formatDms(decimal: number, posChar: string, negChar: string): string {
  const dir = decimal >= 0 ? posChar : negChar;
  const abs = Math.abs(decimal);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  return `${deg}° ${min}' ${sec.toFixed(2)}" ${dir}`;
}

function parseExifGps(tags: Record<string, any>): GpsCoordinates | null {
  const latArr = tags.GPSLatitude;
  const lngArr = tags.GPSLongitude;
  if (!Array.isArray(latArr) || !Array.isArray(lngArr) || latArr.length < 3 || lngArr.length < 3) {
    return null;
  }

  const latDeg = toNumeric(latArr[0]);
  const latMin = toNumeric(latArr[1]);
  const latSec = toNumeric(latArr[2]);
  const lngDeg = toNumeric(lngArr[0]);
  const lngMin = toNumeric(lngArr[1]);
  const lngSec = toNumeric(lngArr[2]);

  if ([latDeg, latMin, latSec, lngDeg, lngMin, lngSec].some((n) => !Number.isFinite(n))) {
    return null;
  }

  const latRef = String(tags.GPSLatitudeRef || 'N').trim().toUpperCase();
  const lngRef = String(tags.GPSLongitudeRef || 'E').trim().toUpperCase();

  let lat = latDeg + latMin / 60 + latSec / 3600;
  let lng = lngDeg + lngMin / 60 + lngSec / 3600;

  if (latRef === 'S') lat = -Math.abs(lat);
  if (lngRef === 'W') lng = -Math.abs(lng);

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }

  let altitude: string | null = null;
  if (tags.GPSAltitude !== undefined) {
    const alt = toNumeric(tags.GPSAltitude);
    if (Number.isFinite(alt)) {
      const ref = Number(tags.GPSAltitudeRef) === 1 ? ' di bawah permukaan laut' : ' mdpl';
      altitude = `${alt.toFixed(1)} m${ref}`;
    }
  }

  let gpsTimestamp: string | null = null;
  if (Array.isArray(tags.GPSTimeStamp) && tags.GPSTimeStamp.length >= 3) {
    const h = Math.floor(toNumeric(tags.GPSTimeStamp[0])).toString().padStart(2, '0');
    const m = Math.floor(toNumeric(tags.GPSTimeStamp[1])).toString().padStart(2, '0');
    const s = Math.floor(toNumeric(tags.GPSTimeStamp[2])).toString().padStart(2, '0');
    const dateStamp = tags.GPSDateStamp ? `${String(tags.GPSDateStamp).replace(/:/g, '-')} ` : '';
    gpsTimestamp = `${dateStamp}${h}:${m}:${s} UTC`;
  }

  return {
    lat,
    lng,
    latRef,
    lngRef,
    latDms: formatDms(lat, 'N', 'S'),
    lngDms: formatDms(lng, 'E', 'W'),
    altitude,
    gpsTimestamp,
  };
}

function cleanExifString(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  const text = String(raw);
  const multiNulIdx = text.search(/\u0000{2,}/);
  const sliced = multiNulIdx >= 0 ? text.slice(0, multiNulIdx) : text;
  return sliced
    .replace(/[\u0000-\u001F\u007F\uFFFD]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseExifDateTime(tags: Record<string, any>): {
  dateRaw: string | null;
  dateFormatted: string | null;
  timeRaw: string | null;
} {
  const raw =
    tags.DateTimeOriginal ||
    tags.CreateDate ||
    tags.DateTimeDigitized ||
    tags.DateTime ||
    null;

  if (!raw || typeof raw !== 'string') {
    return { dateRaw: null, dateFormatted: null, timeRaw: null };
  }

  const trimmed = cleanExifString(raw);
  if (!trimmed) {
    return { dateRaw: null, dateFormatted: null, timeRaw: null };
  }
  const match = trimmed.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})(?:\s+(\d{2}:\d{2}:\d{2}))?/);
  if (!match) {
    return { dateRaw: trimmed, dateFormatted: trimmed, timeRaw: null };
  }

  const [, year, month, day, time] = match;
  const isoDate = `${year}-${month}-${day}`;
  let formatted = isoDate;
  const parsed = new Date(`${isoDate}T${time || '00:00:00'}`);
  if (!Number.isNaN(parsed.getTime())) {
    formatted = parsed.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }

  return {
    dateRaw: isoDate,
    dateFormatted: formatted,
    timeRaw: time || null,
  };
}

function formatExifTagValue(key: string, val: any): string {
  if (val === null || val === undefined) return '—';
  if (key === 'thumbnail' || key === 'MakerNote' || key === 'UserComment') {
    if (val instanceof Uint8Array || Array.isArray(val)) {
      return `[Binary Data • ${val.length} bytes]`;
    }
    if (typeof val === 'object') {
      return '[Embedded Binary / Struct]';
    }
  }
  if (typeof val === 'object' && 'numerator' in val && 'denominator' in val) {
    const num = Number(val.numerator);
    const den = Number(val.denominator);
    if (!den) return '0';
    if (key === 'ExposureTime' && num > 0 && num < den) {
      return `1/${Math.round(den / num)} s (${(num / den).toFixed(4)}s)`;
    }
    if (key === 'FNumber') {
      return `f/${(num / den).toFixed(1)}`;
    }
    if (key === 'FocalLength') {
      return `${(num / den).toFixed(1)} mm`;
    }
    return Number.isInteger(num / den) ? String(num / den) : (num / den).toFixed(4);
  }
  if (Array.isArray(val)) {
    if (val.length > 16) return `[Array • ${val.length} items]`;
    return val.map((item) => formatExifTagValue(key, item)).join(', ');
  }
  if (val instanceof Uint8Array) {
    return `[Uint8Array • ${val.length} bytes]`;
  }
  if (typeof val === 'object') {
    try {
      return cleanExifString(JSON.stringify(val)) || '—';
    } catch {
      return cleanExifString(val) || '—';
    }
  }
  return cleanExifString(val) || '—';
}

async function parsePngTextChunks(file: File): Promise<Array<{ key: string; value: string }>> {
  const chunks: Array<{ key: string; value: string }> = [];
  if (!file.type.includes('png') && !file.name.toLowerCase().endsWith('.png')) {
    return chunks;
  }
  try {
    const buffer = await file.slice(0, 2 * 1024 * 1024).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    // Verify PNG signature
    const sig = [137, 80, 78, 71, 13, 10, 26, 10];
    for (let i = 0; i < sig.length; i++) {
      if (bytes[i] !== sig[i]) return chunks;
    }

    const decoder = new TextDecoder('utf-8', { fatal: false });
    let offset = 8;
    while (offset + 8 < bytes.length) {
      const length =
        ((bytes[offset] << 24) >>> 0) +
        (bytes[offset + 1] << 16) +
        (bytes[offset + 2] << 8) +
        bytes[offset + 3];
      const type = String.fromCharCode(
        bytes[offset + 4],
        bytes[offset + 5],
        bytes[offset + 6],
        bytes[offset + 7]
      );
      const dataStart = offset + 8;
      const dataEnd = Math.min(dataStart + length, bytes.length);

      if (type === 'tEXt' && length > 0 && length < 32768) {
        const slice = bytes.slice(dataStart, dataEnd);
        const nullIdx = slice.indexOf(0);
        if (nullIdx > 0) {
          const key = decoder.decode(slice.slice(0, nullIdx)).trim();
          const value = decoder.decode(slice.slice(nullIdx + 1)).trim();
          if (key && value) chunks.push({ key, value });
        }
      } else if (type === 'iTXt' && length > 0 && length < 65536) {
        const slice = bytes.slice(dataStart, dataEnd);
        const nullIdx = slice.indexOf(0);
        if (nullIdx > 0) {
          const key = decoder.decode(slice.slice(0, nullIdx)).trim();
          // Skip compression flag, method, language tag, translated keyword
          let cursor = nullIdx + 3;
          let nulls = 0;
          while (cursor < slice.length && nulls < 2) {
            if (slice[cursor] === 0) nulls++;
            cursor++;
          }
          const value = decoder.decode(slice.slice(cursor)).trim();
          if (key && value) chunks.push({ key, value: value.slice(0, 600) });
        }
      } else if (type === 'eXIf') {
        chunks.push({ key: 'PNG eXIf Chunk', value: `Ditemukan (${length} bytes)` });
      }

      if (type === 'IEND') break;
      offset = dataStart + length + 4;
    }
  } catch {
    // ignore malformed PNG chunk scan
  }
  return chunks;
}

function readExifTags(target: File | Blob): Promise<Record<string, any>> {
  return new Promise((resolve) => {
    if (!window.EXIF?.getData) {
      resolve({});
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({});
      }
    }, 3500);

    try {
      window.EXIF.getData(target, function (this: any) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        try {
          const tags = window.EXIF?.getAllTags(this) || {};
          resolve(tags);
        } catch {
          resolve({});
        }
      });
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve({});
      }
    }
  });
}

function readImageDimensions(objectUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = objectUrl;
  });
}

async function scrubImageMetadata(file: File): Promise<Blob> {
  const targetMime =
    file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')
      ? 'image/png'
      : 'image/jpeg';

  let width = 0;
  let height = 0;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung Canvas 2D untuk pembersihan metadata.');
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      width = bitmap.width;
      height = bitmap.height;
      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
    } catch {
      // Fallback to HTMLImageElement
    }
  }

  if (width === 0 || height === 0) {
    const tempUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Gagal mendekode file gambar.'));
        el.src = tempUrl;
      });
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Gagal membuat file gambar bersih.'));
        else resolve(blob);
      },
      targetMime,
      targetMime === 'image/jpeg' ? 0.95 : undefined
    );
  });
}

interface InteractiveGoogleMapCardProps {
  gps: GpsCoordinates;
  fileName: string;
}

const InteractiveGoogleMapCard: React.FC<InteractiveGoogleMapCardProps> = ({ gps, fileName }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const [sdkError, setSdkError] = useState(false);

  const center = useMemo(() => ({ lat: gps.lat, lng: gps.lng }), [gps.lat, gps.lng]);

  useEffect(() => {
    const prevAuthFailure = (window as any).gm_authFailure;
    (window as any).gm_authFailure = () => {
      setSdkError(true);
      if (typeof prevAuthFailure === 'function') prevAuthFailure();
    };
    return () => {
      (window as any).gm_authFailure = prevAuthFailure;
    };
  }, []);

  if (HAS_VALID_MAPS_KEY && !sdkError) {
    return (
      <div className="h-[320px] w-full rounded-lg overflow-hidden border border-[#262626] bg-[#0B0B0D]">
        <APIProvider apiKey={GOOGLE_MAPS_API_KEY} libraries={['marker']}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={center}
            center={center}
            defaultZoom={15}
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <AdvancedMarker
              ref={markerRef}
              position={center}
              onClick={() => setInfoOpen(true)}
              title={`Lokasi Foto: ${fileName}`}
            >
              <Pin background="#EF4444" borderColor="#991B1B" glyphColor="#FFFFFF" />
            </AdvancedMarker>
            {infoOpen && marker && (
              <InfoWindow anchor={marker} onCloseClick={() => setInfoOpen(false)} maxWidth={240}>
                <div className="text-xs text-slate-900 space-y-1 p-0.5">
                  <div className="font-bold truncate">{fileName}</div>
                  <div className="font-mono text-[11px]">
                    {gps.lat.toFixed(6)}, {gps.lng.toFixed(6)}
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </APIProvider>
      </div>
    );
  }

  // Fallback Google Maps interactive embed when VITE_GOOGLE_MAPS_API_KEY is not configured yet
  const embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(
    `${gps.lat},${gps.lng}`
  )}&z=15&output=embed`;

  return (
    <div className="space-y-2">
      <div className="h-[320px] w-full rounded-lg overflow-hidden border border-[#262626] bg-[#0B0B0D]">
        <iframe
          title={`Peta Google Maps ${fileName}`}
          src={embedSrc}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </div>
  );
};

export const MetadataExtractorPage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const cleanUrlRef = useRef<string | null>(null);

  const [exifReady, setExifReady] = useState<boolean>(
    Boolean(typeof window !== 'undefined' && window.EXIF?.getData)
  );
  const [exifLoadError, setExifLoadError] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<ExtractedMetadata | null>(null);

  const [cleaning, setCleaning] = useState(false);
  const [cleanResult, setCleanResult] = useState<CleanPhotoResult | null>(null);

  const [tagFilter, setTagFilter] = useState('');
  const [copiedCoords, setCopiedCoords] = useState(false);

  useEffect(() => {
    let active = true;
    loadExifJsFromCdn()
      .then(() => {
        if (active) setExifReady(true);
      })
      .catch((err) => {
        if (active) setExifLoadError(err?.message || 'Gagal memuat exif-js dari CDN.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (cleanUrlRef.current) URL.revokeObjectURL(cleanUrlRef.current);
    };
  }, []);

  const resetAll = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (cleanUrlRef.current) {
      URL.revokeObjectURL(cleanUrlRef.current);
      cleanUrlRef.current = null;
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setMetadata(null);
    setCleanResult(null);
    setErrorMsg(null);
    setTagFilter('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const processFile = useCallback(async (file: File) => {
    setErrorMsg(null);
    const lowerName = file.name.toLowerCase();
    const isValidExt =
      lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.png');
    const isValidMime = file.type === 'image/jpeg' || file.type === 'image/png';

    if (!isValidExt && !isValidMime) {
      setErrorMsg('Format file tidak didukung. Harap unggah gambar JPG, JPEG, atau PNG.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg('Ukuran file melebihi batas 50 MB.');
      return;
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (cleanUrlRef.current) {
      URL.revokeObjectURL(cleanUrlRef.current);
      cleanUrlRef.current = null;
    }

    const objUrl = URL.createObjectURL(file);
    previewUrlRef.current = objUrl;
    setSelectedFile(file);
    setPreviewUrl(objUrl);
    setCleanResult(null);
    setMetadata(null);
    setExtracting(true);
    setTagFilter('');

    try {
      await loadExifJsFromCdn();
      setExifReady(true);

      const [tags, dims, pngChunks] = await Promise.all([
        readExifTags(file),
        readImageDimensions(objUrl),
        parsePngTextChunks(file),
      ]);

      const { dateRaw, dateFormatted, timeRaw } = parseExifDateTime(tags);
      const gps = parseExifGps(tags);
      const make = cleanExifString(tags.Make) || null;
      const model = cleanExifString(tags.Model) || null;
      const software = cleanExifString(tags.Software) || null;

      const allTags = Object.entries(tags)
        .filter(([k]) => k !== 'undefined')
        .map(([key, val]) => ({
          key,
          value: formatExifTagValue(key, val),
        }))
        .sort((a, b) => a.key.localeCompare(b.key));

      const extType =
        file.type || (lowerName.endsWith('.png') ? 'image/png' : 'image/jpeg');

      const extracted: ExtractedMetadata = {
        fileName: file.name,
        fileSizeBytes: file.size,
        fileSizeFormatted: formatBytes(file.size),
        fileType: extType,
        width: dims.width,
        height: dims.height,
        lastModified: new Date(file.lastModified).toLocaleString('id-ID'),
        dateTaken: dateRaw,
        dateTakenFormatted: dateFormatted,
        timeTaken: timeRaw,
        make,
        model,
        software,
        gps,
        allTags,
        pngChunks,
        rawTagCount: allTags.length,
      };

      setMetadata(extracted);
      addHistory(
        file.name,
        'Metadata Extractor',
        gps ? `${allTags.length} EXIF + GPS` : `${allTags.length} TAG EXIF`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengekstrak metadata EXIF dari foto.');
    } finally {
      setExtracting(false);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handleStripMetadata = useCallback(async (): Promise<CleanPhotoResult | null> => {
    if (!selectedFile) return null;
    setCleaning(true);
    setErrorMsg(null);
    try {
      const cleanBlob = await scrubImageMetadata(selectedFile);
      const verifiedTags = await readExifTags(cleanBlob);
      const verifiedCount = Object.keys(verifiedTags).length;

      if (cleanUrlRef.current) {
        URL.revokeObjectURL(cleanUrlRef.current);
      }
      const cleanUrl = URL.createObjectURL(cleanBlob);
      cleanUrlRef.current = cleanUrl;

      const baseName = selectedFile.name.replace(/\.(jpe?g|png)$/i, '');
      const ext = cleanBlob.type === 'image/png' ? 'png' : 'jpg';
      const cleanFileName = `${baseName}-bersih.${ext}`;

      const res: CleanPhotoResult = {
        blob: cleanBlob,
        url: cleanUrl,
        fileName: cleanFileName,
        sizeBytes: cleanBlob.size,
        mimeType: cleanBlob.type,
        verifiedTagCount: verifiedCount,
      };
      setCleanResult(res);
      addHistory(selectedFile.name, 'Sanitasi Metadata', `${verifiedCount} EXIF TERSISA`);
      return res;
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membersihkan metadata foto.');
      return null;
    } finally {
      setCleaning(false);
    }
  }, [selectedFile]);

  const handleDownloadCleanPhoto = async () => {
    let target = cleanResult;
    if (!target) {
      target = await handleStripMetadata();
    }
    if (!target) return;

    const link = document.createElement('a');
    link.href = target.url;
    link.download = target.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleCopyCoords = () => {
    if (!metadata?.gps) return;
    const text = `${metadata.gps.lat.toFixed(6)}, ${metadata.gps.lng.toFixed(6)}`;
    navigator.clipboard.writeText(text);
    setCopiedCoords(true);
    window.setTimeout(() => setCopiedCoords(false), 1800);
  };

  const filteredTags = useMemo(() => {
    if (!metadata) return [];
    const q = tagFilter.trim().toLowerCase();
    const combined = [
      ...metadata.allTags,
      ...metadata.pngChunks.map((c) => ({ key: `PNG:${c.key}`, value: c.value })),
    ];
    if (!q) return combined;
    return combined.filter(
      (item) => item.key.toLowerCase().includes(q) || item.value.toLowerCase().includes(q)
    );
  }, [metadata, tagFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#262626] pb-4">
        <div>
          <div className="text-xs font-mono text-[#7C3AED] tracking-wide">
            Forensik Media · EXIF &amp; GPS Inspector
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight mt-0.5">
            Metadata Extractor &amp; Photo Sanitizer
          </h1>
          <p className="text-xs text-[#888888] mt-1 max-w-2xl">
            Analisis metadata EXIF foto (JPG/PNG) langsung di browser menggunakan exif-js, lacak koordinat GPS di Google Maps, dan bersihkan seluruh jejak metadata sebelum membagikan foto.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#888888] font-mono shrink-0">
          <span>Engine: {exifReady ? 'exif-js CDN siap' : 'Memuat exif-js...'}</span>
          {selectedFile && (
            <button
              type="button"
              onClick={resetAll}
              className="ml-2 px-3 py-1.5 rounded-lg bg-[#161616] hover:bg-[#1F1F1F] border border-[#262626] text-[#CCCCCC] hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 text-red-400" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {exifLoadError && (
        <div className="p-3.5 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{exifLoadError}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-red-950/30 border border-red-900/50 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Drag & Drop Upload Zone */}
      {!selectedFile ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`rounded-xl border-2 border-dashed p-10 md:p-14 text-center transition-all cursor-pointer select-none ${
            isDragging
              ? 'border-[#22D3EE] bg-[#22D3EE]/5'
              : 'border-[#2E2E2E] bg-[#141414] hover:border-[#7C3AED]/70 hover:bg-[#16161A]'
          }`}
        >
          <div className="w-14 h-14 mx-auto rounded-xl bg-[#1A1A1F] border border-[#2D2D35] flex items-center justify-center mb-4">
            <Upload className={`w-6 h-6 ${isDragging ? 'text-[#22D3EE]' : 'text-[#7C3AED]'}`} />
          </div>
          <h2 className="text-base font-semibold text-white">
            Seret &amp; Lepaskan Foto di Sini
          </h2>
          <p className="text-xs text-[#888888] mt-1.5 max-w-md mx-auto leading-relaxed">
            Atau klik area ini untuk memilih foto <span className="text-[#CCCCCC] font-mono">JPG / JPEG / PNG</span> dari perangkat Anda. Seluruh proses ekstraksi dan penghapusan metadata berjalan 100% lokal di browser.
          </p>
          <div className="mt-5 flex items-center justify-center">
            <span className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap">
              <ImageIcon className="w-4 h-4" />
              <span>Pilih Foto (JPG / PNG)</span>
            </span>
          </div>
          <div className="mt-4 text-[11px] font-mono text-[#666666]">
            Maksimal 50 MB · EXIF · GPS · Perangkat · Sanitasi Canvas
          </div>
        </div>
      ) : (
        /* Populated Workspace: 2 Columns */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Kolom Kiri: Preview Foto, Tombol Hapus/Download, & Ringkasan EXIF Utama */}
          <div className="lg:col-span-5 space-y-5">
            {/* Preview & Drop Replacement Card */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={handleDrop}
              className={`bg-[#161616] border rounded-xl p-4 space-y-4 transition-colors ${
                isDragging ? 'border-[#22D3EE]' : 'border-[#262626]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#262626]">
                <div className="flex items-center gap-2 min-w-0">
                  <ImageIcon className="w-4 h-4 text-[#7C3AED] shrink-0" />
                  <span className="text-sm font-semibold text-white truncate">
                    {selectedFile.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded bg-[#101010] hover:bg-[#1E1E1E] border border-[#262626] text-[11px] text-[#CCCCCC] hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Ganti Foto</span>
                </button>
              </div>

              {previewUrl && (
                <div className="relative rounded-lg overflow-hidden bg-[#0B0B0D] border border-[#242424] flex items-center justify-center max-h-[280px]">
                  <img
                    src={previewUrl}
                    alt={selectedFile.name}
                    className="max-h-[280px] w-auto object-contain"
                  />
                </div>
              )}

              {/* Action Buttons: Hapus Metadata & Download Foto Bersih */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleStripMetadata}
                  disabled={cleaning || extracting}
                  className="px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {cleaning ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Eraser className="w-4 h-4" />
                  )}
                  <span>{cleaning ? 'Membersihkan...' : 'Hapus Metadata'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCleanPhoto}
                  disabled={cleaning || extracting}
                  className="px-4 py-2.5 rounded-lg bg-[#101010] hover:bg-[#1A1A1E] border border-[#22D3EE]/50 text-[#22D3EE] disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Foto Bersih</span>
                </button>
              </div>

              {cleanResult && (
                <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-900/50 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-400">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Foto Bersih Terverifikasi ({cleanResult.verifiedTagCount} Tag EXIF Tersisa)</span>
                  </div>
                  <div className="text-[11px] text-[#AAAAAA] font-mono tabular-nums">
                    {formatBytes(selectedFile.size)} → {formatBytes(cleanResult.sizeBytes)} ·{' '}
                    {cleanResult.fileName}
                  </div>
                </div>
              )}
            </div>

            {/* Core File & EXIF Telemetry Fields */}
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#262626] pb-2.5">
                <h2 className="text-sm font-semibold text-white">Ringkasan Informasi &amp; EXIF</h2>
                {metadata && (
                  <span className="text-[11px] font-mono tabular-nums text-[#888888]">
                    {metadata.rawTagCount} tag EXIF
                  </span>
                )}
              </div>

              {extracting ? (
                <div className="py-10 text-center space-y-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#7C3AED] mx-auto" />
                  <div className="text-xs text-[#888888]">Membaca header biner &amp; EXIF...</div>
                </div>
              ) : metadata ? (
                <div className="divide-y divide-[#222222] text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#888888] flex items-center gap-2 shrink-0">
                      <FileText className="w-3.5 h-3.5 text-[#7C3AED]" />
                      Nama File
                    </span>
                    <span className="text-white font-mono truncate text-right">{metadata.fileName}</span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#888888] flex items-center gap-2 shrink-0">
                      <ImageIcon className="w-3.5 h-3.5 text-[#22D3EE]" />
                      Ukuran
                    </span>
                    <span className="text-white font-mono tabular-nums text-right">
                      {metadata.fileSizeFormatted}{' '}
                      <span className="text-[#777777]">
                        ({metadata.fileSizeBytes.toLocaleString('id-ID')} B)
                      </span>
                    </span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#888888] flex items-center gap-2 shrink-0">
                      <FileText className="w-3.5 h-3.5 text-[#A78BFA]" />
                      Tipe &amp; Dimensi
                    </span>
                    <span className="text-white font-mono tabular-nums text-right">
                      {metadata.fileType}
                      {metadata.width > 0 ? ` · ${metadata.width} × ${metadata.height} px` : ''}
                    </span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#888888] flex items-center gap-2 shrink-0">
                      <Calendar className="w-3.5 h-3.5 text-[#10B981]" />
                      Tanggal Diambil
                    </span>
                    <span className="text-white font-mono tabular-nums text-right">
                      {metadata.dateTakenFormatted || (
                        <span className="text-[#666666]">Tidak ada di EXIF</span>
                      )}
                    </span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#888888] flex items-center gap-2 shrink-0">
                      <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                      Jam
                    </span>
                    <span className="text-white font-mono tabular-nums text-right">
                      {metadata.timeTaken || (
                        <span className="text-[#666666]">Tidak ada di EXIF</span>
                      )}
                    </span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#888888] flex items-center gap-2 shrink-0">
                      <Smartphone className="w-3.5 h-3.5 text-[#3B82F6]" />
                      Merk HP / Kamera
                    </span>
                    <span className="text-white font-mono text-right min-w-0 break-words">
                      {metadata.make || <span className="text-[#666666]">Tidak tersedia</span>}
                    </span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#888888] flex items-center gap-2 shrink-0">
                      <Camera className="w-3.5 h-3.5 text-[#EC4899]" />
                      Model
                    </span>
                    <span className="text-white font-mono text-right min-w-0 break-words">
                      {metadata.model || <span className="text-[#666666]">Tidak tersedia</span>}
                    </span>
                  </div>

                  {metadata.software && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-[#888888] shrink-0">Software / OS</span>
                      <span className="text-[#CCCCCC] font-mono truncate text-right min-w-0">
                        {metadata.software}
                      </span>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Kolom Kanan: Lokasi GPS + Google Maps + Tabel Semua Tag EXIF */}
          <div className="lg:col-span-7 space-y-5">
            {/* GPS & Google Maps Panel */}
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-red-400" />
                  <h2 className="text-sm font-semibold text-white">Lokasi GPS &amp; Peta Google Maps</h2>
                </div>

                {metadata?.gps && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCoords}
                      className="px-2.5 py-1 rounded bg-[#101010] hover:bg-[#1E1E1E] border border-[#262626] text-[11px] font-mono text-[#CCCCCC] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {copiedCoords ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#7C3AED]" />
                      )}
                      <span>{copiedCoords ? 'Tersalin' : 'Salin Koordinat'}</span>
                    </button>
                    <a
                      href={`https://www.google.com/maps?q=${metadata.gps.lat},${metadata.gps.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded bg-[#101010] hover:bg-[#1E1E1E] border border-[#262626] text-[11px] font-mono text-[#22D3EE] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Buka Google Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              {extracting ? (
                <div className="h-[320px] flex items-center justify-center text-xs text-[#888888]">
                  Memeriksa koordinat GPS EXIF...
                </div>
              ) : metadata?.gps ? (
                <div className="space-y-3">
                  {/* Coordinate Metrics Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-[#111111] border border-[#242424]">
                      <div className="text-[11px] text-[#777777]">Latitude</div>
                      <div className="text-sm font-mono font-bold text-[#22D3EE] tabular-nums mt-0.5">
                        {metadata.gps.lat.toFixed(6)}
                      </div>
                      <div className="text-[11px] font-mono text-[#888888] tabular-nums mt-0.5">
                        {metadata.gps.latDms}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-[#111111] border border-[#242424]">
                      <div className="text-[11px] text-[#777777]">Longitude</div>
                      <div className="text-sm font-mono font-bold text-[#22D3EE] tabular-nums mt-0.5">
                        {metadata.gps.lng.toFixed(6)}
                      </div>
                      <div className="text-[11px] font-mono text-[#888888] tabular-nums mt-0.5">
                        {metadata.gps.lngDms}
                      </div>
                    </div>
                  </div>

                  {(metadata.gps.altitude || metadata.gps.gpsTimestamp) && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#888888] tabular-nums">
                      {metadata.gps.altitude && <span>Ketinggian: {metadata.gps.altitude}</span>}
                      {metadata.gps.altitude && metadata.gps.gpsTimestamp && (
                        <span aria-hidden="true">·</span>
                      )}
                      {metadata.gps.gpsTimestamp && (
                        <span>Waktu GPS: {metadata.gps.gpsTimestamp}</span>
                      )}
                    </div>
                  )}

                  {/* Interactive Google Maps View */}
                  <InteractiveGoogleMapCard gps={metadata.gps} fileName={metadata.fileName} />
                </div>
              ) : (
                <div className="h-[240px] rounded-lg bg-[#101010] border border-[#242424] flex flex-col items-center justify-center text-center p-6 space-y-2">
                  <MapPin className="w-7 h-7 text-[#555555]" />
                  <div className="text-sm font-semibold text-white">
                    Koordinat GPS Tidak Ditemukan
                  </div>
                  <p className="text-xs text-[#777777] max-w-md leading-relaxed">
                    Foto ini tidak memiliki tag GPS (<span className="font-mono">GPSLatitude / GPSLongitude</span>). Hal ini wajar untuk gambar hasil screenshot, PNG, atau foto yang sudah dikompres oleh WhatsApp/media sosial.
                  </p>
                </div>
              )}
            </div>

            {/* Full Raw EXIF Tags Inspector */}
            <div className="bg-[#161616] border border-[#262626] rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#262626] pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">Semua Metadata EXIF Lengkap</h2>
                  <p className="text-[11px] text-[#777777]">
                    Inspeksi seluruh tag yang diekstrak dari struktur header foto.
                  </p>
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[#666666] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tagFilter}
                    onChange={(e) => setTagFilter(e.target.value)}
                    placeholder="Filter tag EXIF..."
                    className="w-full bg-[#101010] border border-[#262626] focus:border-[#7C3AED] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#555555] outline-none"
                  />
                </div>
              </div>

              {extracting ? (
                <div className="py-8 text-center text-xs text-[#888888]">Memuat daftar tag EXIF...</div>
              ) : filteredTags.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#777777]">
                  {metadata && metadata.rawTagCount === 0 && metadata.pngChunks.length === 0
                    ? 'Tidak ada tag EXIF maupun chunk teks yang tersimpan pada file ini.'
                    : 'Tidak ada tag yang cocok dengan kata kunci filter.'}
                </div>
              ) : (
                <div className="max-h-[340px] overflow-y-auto divide-y divide-[#222222] text-xs">
                  {filteredTags.map((tag, idx) => (
                    <div
                      key={`${tag.key}-${idx}`}
                      className="py-2 px-2 hover:bg-[#1A1A1F] flex items-start justify-between gap-4 transition-colors"
                    >
                      <span className="font-mono text-[#A78BFA] shrink-0">{tag.key}</span>
                      <span className="font-mono text-[#E5E5E5] tabular-nums text-right break-all">
                        {tag.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
