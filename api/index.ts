import type { IncomingMessage, ServerResponse } from 'node:http';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

// --- Response & Request Helpers ---

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.writableEnded || res.headersSent) return;
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(payload);
}

function getHeader(req: IncomingMessage, name: string): string {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  return String(val || '').trim();
}

// --- Security Helpers (SSRF & Input Validation) ---

export function isPrivateOrReservedIp(ip: string): boolean {
  if (!net.isIP(ip)) return true;

  const cleanIp = ip.startsWith('::ffff:') ? ip.slice(7) : ip;

  if (net.isIPv4(cleanIp)) {
    const parts = cleanIp.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  const lower = cleanIp.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // Link-local
  }
  return false;
}

export function normalizeHostname(raw: string): string | null {
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      cleaned = parsed.hostname.toLowerCase();
    } catch {
      return null;
    }
  } else {
    cleaned = cleaned.split('/')[0].split(':')[0];
  }

  if (
    cleaned === 'localhost' ||
    cleaned.endsWith('.local') ||
    cleaned.endsWith('.internal') ||
    cleaned.length > 253 ||
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)
  ) {
    return null;
  }
  return cleaned;
}

export async function assertPublicHost(hostname: string): Promise<string> {
  const records = await dns.lookup(hostname, { all: true });
  if (!records.length) {
    throw new Error('Domain tidak memiliki catatan DNS (NXDOMAIN)');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Akses ke alamat IP privat/internal tidak diizinkan');
    }
  }
  return records[0].address;
}

// --- Simple In-Memory Cache ---
interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}
const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

interface GeoIpInfo {
  ip: string;
  country: string;
  countryCode: string;
  city: string;
  lat: number;
  lon: number;
  isp: string;
  asn: string;
}

async function batchGeolocateIps(ips: string[]): Promise<Map<string, GeoIpInfo>> {
  const result = new Map<string, GeoIpInfo>();
  const uniqueIps = Array.from(new Set(ips.filter((ip) => net.isIP(ip) && !isPrivateOrReservedIp(ip)))).slice(0, 45);
  if (!uniqueIps.length) return result;

  try {
    const batchRes = await fetch(
      'http://ip-api.com/batch?fields=status,country,countryCode,city,lat,lon,isp,org,as,query',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'BARAOSINT-Intel/2.0' },
        body: JSON.stringify(uniqueIps),
        signal: AbortSignal.timeout(4500),
      }
    );
    if (batchRes.ok) {
      const items: any[] = await batchRes.json();
      if (Array.isArray(items)) {
        for (const item of items) {
          if (
            item &&
            item.status === 'success' &&
            typeof item.lat === 'number' &&
            typeof item.lon === 'number' &&
            item.query
          ) {
            result.set(item.query, {
              ip: item.query,
              country: item.country || item.countryCode || 'Unknown',
              countryCode: item.countryCode || 'UNK',
              city: item.city || item.country || 'Unknown',
              lat: item.lat,
              lon: item.lon,
              isp: item.isp || item.org || 'Unknown',
              asn: item.as || '-',
            });
          }
        }
      }
    }
  } catch {
    // Fallback below
  }

  // Fallback to ipwho.is for any unresolved priority IPs if batch failed
  if (result.size === 0) {
    const fallbackSettled = await Promise.allSettled(
      uniqueIps.slice(0, 12).map((ip) =>
        fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json())
      )
    );
    for (const g of fallbackSettled) {
      if (g.status === 'fulfilled' && g.value && g.value.success !== false && typeof g.value.latitude === 'number') {
        result.set(g.value.ip, {
          ip: g.value.ip,
          country: g.value.country || g.value.country_code || 'Unknown',
          countryCode: g.value.country_code || 'UNK',
          city: g.value.city || g.value.country || 'Unknown',
          lat: g.value.latitude,
          lon: g.value.longitude,
          isp: g.value.connection?.isp || g.value.connection?.org || 'Unknown',
          asn: g.value.connection?.asn ? `AS${g.value.connection.asn}` : '-',
        });
      }
    }
  }

  return result;
}

function classifyIndonesiaRegion(lat: number, lon: number): string {
  if (lon < 105.5 && lat > -6.0) return 'Sumatera';
  if (lon >= 105.0 && lon <= 115.0 && lat <= -5.5 && lat >= -9.0) return 'Jawa';
  if (lon >= 108.0 && lon <= 119.5 && lat > -4.5 && lat <= 4.5) return 'Kalimantan';
  if (lon > 118.0 && lon <= 126.0 && lat > -6.0 && lat <= 2.5) return 'Sulawesi';
  if (lon > 114.5 && lon <= 127.5 && lat < -6.0) return 'Bali & Nusa Tenggara';
  if (lon > 125.0 && lon <= 132.0 && lat >= -8.0 && lat <= 3.0) return 'Maluku';
  if (lon > 130.0) return 'Papua';
  return 'Lainnya';
}

async function getRdapServerForDomain(domain: string): Promise<string | null> {
  const tld = domain.split('.').pop()?.toLowerCase() || '';
  let bootstrap = getCached<any>('iana_rdap_dns');
  if (!bootstrap) {
    const r = await fetch('https://data.iana.org/rdap/dns.json', { signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      bootstrap = await r.json();
      setCached('iana_rdap_dns', bootstrap, 3600_000);
    }
  }
  const services: any[] = bootstrap?.services || [];
  for (const [tlds, urls] of services) {
    if (Array.isArray(tlds) && tlds.includes(tld) && Array.isArray(urls) && urls.length > 0) {
      return String(urls[0]).replace(/\/+$/, '');
    }
  }
  return null;
}

function inspectTlsCert(hostname: string): Promise<any> {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: hostname, port: 443, servername: hostname, timeout: 5000, rejectUnauthorized: false },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          socket.end();
          if (!cert || !cert.subject) {
            resolve(null);
            return;
          }
          resolve({
            subject: cert.subject?.CN || '-',
            issuer: cert.issuer?.O || cert.issuer?.CN || '-',
            validFrom: cert.valid_from,
            validTo: cert.valid_to,
            serialNumber: cert.serialNumber,
            fingerprint256: cert.fingerprint256,
            authorized: socket.authorized,
          });
        } catch {
          socket.destroy();
          resolve(null);
        }
      }
    );
    socket.on('timeout', () => {
      socket.destroy();
      resolve(null);
    });
    socket.on('error', () => {
      resolve(null);
    });
  });
}

// --- Route Handlers ---

async function handleCyberPatrol(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const forceRefresh = searchParams.get('refresh') === '1';
    if (!forceRefresh) {
      const cached = getCached('cyber_patrol');
      if (cached) return sendJson(res, 200, cached);
    }

    const [feodoRes, phishRes, cisaRes, sansRes, blocklistRes] = await Promise.allSettled([
      fetch('https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json', {
        headers: { 'User-Agent': 'BARAOSINT-Intel/2.0' },
        signal: AbortSignal.timeout(6000),
      }).then((r) => (r.ok ? r.json() : [])),
      fetch('https://openphish.com/feed.txt', {
        headers: { 'User-Agent': 'BARAOSINT-Intel/2.0' },
        signal: AbortSignal.timeout(6000),
      }).then((r) => (r.ok ? r.text() : '')),
      fetch('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', {
        headers: { 'User-Agent': 'BARAOSINT-Intel/2.0' },
        signal: AbortSignal.timeout(6000),
      }).then((r) => (r.ok ? r.json() : { vulnerabilities: [] })),
      fetch('https://isc.sans.edu/api/topips/records/15?json', {
        headers: { 'User-Agent': 'BARAOSINT-Intel/2.0' },
        signal: AbortSignal.timeout(6000),
      }).then((r) => (r.ok ? r.json() : [])),
      fetch('https://api.blocklist.de/getlast.php?time=900', {
        headers: { 'User-Agent': 'BARAOSINT-Intel/2.0' },
        signal: AbortSignal.timeout(6000),
      }).then((r) => (r.ok ? r.text() : '')),
    ]);

    const feodoList: any[] = feodoRes.status === 'fulfilled' && Array.isArray(feodoRes.value) ? feodoRes.value : [];
    const phishText: string = phishRes.status === 'fulfilled' && typeof phishRes.value === 'string' ? phishRes.value : '';
    const phishUrls = phishText.split('\n').map((s) => s.trim()).filter(Boolean);
    const cisaData: any = cisaRes.status === 'fulfilled' ? cisaRes.value : { vulnerabilities: [] };
    const vulns: any[] = Array.isArray(cisaData?.vulnerabilities) ? cisaData.vulnerabilities : [];
    const sansList: any[] = sansRes.status === 'fulfilled' && Array.isArray(sansRes.value) ? sansRes.value : [];
    const blocklistText: string =
      blocklistRes.status === 'fulfilled' && typeof blocklistRes.value === 'string' ? blocklistRes.value : '';
    const blocklistIps = blocklistText
      .split('\n')
      .map((s) => s.trim())
      .filter((ip) => net.isIP(ip) && !isPrivateOrReservedIp(ip));

    const recentThreats: any[] = [];

    for (const item of feodoList.slice(0, 6)) {
      recentThreats.push({
        name: item.malware || 'Botnet C2',
        type: 'C2 Server',
        status: item.status === 'online' ? 'high' : 'medium',
        url: `${item.ip_address}:${item.port}`,
        timestamp: item.first_seen || item.last_online || '-',
        tag: item.country ? `AS${item.as_number || ''} (${item.country})` : 'FeodoTracker',
        source: 'abuse.ch FeodoTracker',
      });
    }

    for (const url of phishUrls.slice(0, 8)) {
      let host = url;
      try {
        host = new URL(url).hostname;
      } catch {
        // ignore
      }
      recentThreats.push({
        name: host,
        type: 'Phishing',
        status: 'high',
        url,
        timestamp: 'Live Feed',
        tag: 'OpenPhish',
        source: 'OpenPhish',
      });
    }

    for (const v of vulns.slice(-6).reverse()) {
      recentThreats.push({
        name: v.cveID || 'CVE',
        type: 'Exploit KEV',
        status: v.knownRansomwareCampaignUse === 'Known' ? 'high' : 'medium',
        url: `${v.vendorProject || ''} ${v.product || ''}`.trim(),
        timestamp: v.dateAdded || '-',
        tag: v.knownRansomwareCampaignUse === 'Known' ? 'Ransomware' : 'CISA KEV',
        source: 'CISA KEV',
      });
    }

    const nowUtc = new Date().toISOString().slice(11, 19) + ' UTC';
    const attackLogs: any[] = [];
    for (const ipItem of sansList.slice(0, 10)) {
      attackLogs.push({
        time: nowUtc,
        sourceIp: ipItem.source || ipItem.ip || '-',
        reports: ipItem.reports || ipItem.count || 0,
        targets: ipItem.targets || 0,
        attack: 'Scanner / Bruteforce Sensor Hit',
        source: 'SANS DShield',
        action: 'DETECTED',
      });
    }
    for (const ip of blocklistIps.slice(0, 6)) {
      attackLogs.push({
        time: nowUtc,
        sourceIp: ip,
        reports: 1,
        targets: 'SSH / Web / Mail',
        attack: 'Serangan Aktif 15 Menit Terakhir',
        source: 'Blocklist.de Live',
        action: 'ACTIVE ATTACK',
      });
    }
    for (const f of feodoList.slice(0, 5)) {
      attackLogs.push({
        time: f.last_online || f.first_seen || '-',
        sourceIp: `${f.ip_address}:${f.port}`,
        reports: 1,
        targets: f.as_number || '-',
        attack: `${f.malware || 'Botnet'} C2 (${f.as_name || 'Unknown ASN'})`,
        source: 'FeodoTracker',
        action: f.status === 'online' ? 'ONLINE C2' : 'MONITORED',
      });
    }

    // Resolve unique active OpenPhish hosts via live DNS to plot real phishing servers
    const phishHostSet = new Set<string>();
    for (const u of phishUrls.slice(0, 20)) {
      try {
        const h = normalizeHostname(new URL(u).hostname);
        if (h) phishHostSet.add(h);
      } catch {
        // ignore
      }
      if (phishHostSet.size >= 6) break;
    }

    const phishResolved = await Promise.allSettled(
      Array.from(phishHostSet).map(async (host) => {
        const lookup = await Promise.race([
          dns.lookup(host),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 1500)),
        ]);
        if (!lookup?.address || isPrivateOrReservedIp(lookup.address)) return null;
        return { host, ip: lookup.address };
      })
    );

    const phishIpEntries: { ip: string; host: string }[] = [];
    for (const r of phishResolved) {
      if (r.status === 'fulfilled' && r.value) {
        phishIpEntries.push(r.value);
      }
    }

    // Collect real threat IPs for batch live GeoIP (zero static coordinates)
    const candidateIps: string[] = [];
    for (const f of feodoList.slice(0, 8)) {
      if (f.ip_address && net.isIP(f.ip_address)) candidateIps.push(f.ip_address);
    }
    for (const p of phishIpEntries) {
      candidateIps.push(p.ip);
    }
    for (const s of sansList.slice(0, 12)) {
      const ip = s.source || s.ip;
      if (ip && net.isIP(ip)) candidateIps.push(ip);
    }
    for (const ip of blocklistIps.slice(0, 15)) {
      candidateIps.push(ip);
    }

    const geoMap = await batchGeolocateIps(candidateIps);
    const seenNodeIps = new Set<string>();
    const mapNodes: any[] = [];

    const pushNode = (
      ip: string,
      category: 'c2' | 'scanner' | 'phishing',
      type: string,
      source: string,
      detail: string
    ) => {
      if (seenNodeIps.has(ip)) return;
      const geo = geoMap.get(ip);
      if (!geo) return;
      seenNodeIps.add(ip);
      mapNodes.push({
        ip: geo.ip,
        country: geo.countryCode,
        countryName: geo.country,
        city: geo.city,
        lat: geo.lat,
        lon: geo.lon,
        isp: geo.isp,
        asn: geo.asn,
        type,
        category,
        source,
        detail,
      });
    };

    for (const f of feodoList.slice(0, 8)) {
      if (f.ip_address) {
        pushNode(
          f.ip_address,
          'c2',
          `${f.malware || 'Botnet'} C2`,
          'FeodoTracker',
          `Port ${f.port || '-'} • ${f.status === 'online' ? 'Online C2' : 'Aktif'}`
        );
      }
    }

    for (const p of phishIpEntries) {
      pushNode(p.ip, 'phishing', 'Phishing Server', 'OpenPhish', `Domain: ${p.host}`);
    }

    for (const s of sansList.slice(0, 12)) {
      const ip = s.source || s.ip;
      if (ip) {
        pushNode(
          ip,
          'scanner',
          'SANS Top Attacker',
          'SANS DShield',
          `${Number(s.reports || 0).toLocaleString('id-ID')} laporan sensor`
        );
      }
    }

    for (const ip of blocklistIps.slice(0, 15)) {
      pushNode(ip, 'scanner', 'Brute/Scanner Aktif', 'Blocklist.de', 'Terdeteksi 15 menit terakhir');
    }

    const monthBuckets = new Map<string, { vuln: number; ransomware: number }>();
    for (const v of vulns) {
      const ym = typeof v.dateAdded === 'string' ? v.dateAdded.slice(0, 7) : '';
      if (!ym) continue;
      const cur = monthBuckets.get(ym) || { vuln: 0, ransomware: 0 };
      cur.vuln += 1;
      if (v.knownRansomwareCampaignUse === 'Known') cur.ransomware += 1;
      monthBuckets.set(ym, cur);
    }
    const trend = Array.from(monthBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([month, counts]) => ({ month, ...counts }));

    const totalKev = vulns.length;
    const totalPhish = phishUrls.length;
    const totalC2 = feodoList.length;
    const totalSansReports = sansList.reduce((acc, s) => acc + Number(s.reports || 0), 0);

    const payload = {
      updatedAt: new Date().toISOString(),
      stats: {
        totalKev,
        totalPhish,
        totalC2,
        totalSansReports,
        activeSensors: sansList.length,
        blocklist15m: blocklistIps.length,
        cisaCatalogVersion: cisaData?.catalogVersion || '-',
      },
      recentThreats,
      attackLogs,
      mapNodes,
      trend,
      sources: {
        feodo: feodoList.length > 0,
        openphish: phishUrls.length > 0,
        cisa: vulns.length > 0,
        sans: sansList.length > 0,
        blocklist: blocklistIps.length > 0,
      },
    };

    setCached('cyber_patrol', payload, 25_000);
    return sendJson(res, 200, payload);
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal memuat feed ancaman real-time' });
  }
}

async function handleIntelCenter(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const q = String(searchParams.get('q') || '').trim().toLowerCase();
    let base = getCached<any>('intel_center_raw');

    if (!base) {
      const [cisaRes, feodoRes, phishRes] = await Promise.allSettled([
        fetch('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', {
          signal: AbortSignal.timeout(8000),
        }).then((r) => (r.ok ? r.json() : { vulnerabilities: [] })),
        fetch('https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json', {
          signal: AbortSignal.timeout(8000),
        }).then((r) => (r.ok ? r.json() : [])),
        fetch('https://openphish.com/feed.txt', {
          signal: AbortSignal.timeout(8000),
        }).then((r) => (r.ok ? r.text() : '')),
      ]);

      const vulns = cisaRes.status === 'fulfilled' && Array.isArray(cisaRes.value?.vulnerabilities)
        ? [...cisaRes.value.vulnerabilities].reverse()
        : [];
      const feodo = feodoRes.status === 'fulfilled' && Array.isArray(feodoRes.value) ? feodoRes.value : [];
      const phish =
        phishRes.status === 'fulfilled' && typeof phishRes.value === 'string'
          ? phishRes.value.split('\n').map((s) => s.trim()).filter(Boolean)
          : [];

      base = { vulns, feodo, phish };
      setCached('intel_center_raw', base, 300_000);
    }

    const filteredVulns = base.vulns
      .filter((v: any) =>
        !q ||
        v.cveID?.toLowerCase().includes(q) ||
        v.vendorProject?.toLowerCase().includes(q) ||
        v.product?.toLowerCase().includes(q) ||
        v.vulnerabilityName?.toLowerCase().includes(q)
      )
      .slice(0, 25);

    const filteredPhish = base.phish
      .filter((u: string) => !q || u.toLowerCase().includes(q))
      .slice(0, 25);

    const filteredFeodo = base.feodo
      .filter((f: any) =>
        !q ||
        f.ip_address?.includes(q) ||
        f.malware?.toLowerCase().includes(q) ||
        f.country?.toLowerCase().includes(q)
      )
      .slice(0, 25);

    return sendJson(res, 200, {
      updatedAt: new Date().toISOString(),
      totals: {
        cisa: base.vulns.length,
        phish: base.phish.length,
        feodo: base.feodo.length,
      },
      vulns: filteredVulns,
      phish: filteredPhish,
      feodo: filteredFeodo,
    });
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal memuat Intel Center' });
  }
}

async function handleKarhutla(req: IncomingMessage, searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const firmsKey = getHeader(req, 'x-firms-key');
    const sensorRaw = String(searchParams.get('sensor') || 'VIIRS_NOAA20_NRT');
    const daysRaw = Number(searchParams.get('days') || 7);
    const days = Math.min(Math.max(Number.isFinite(daysRaw) ? Math.floor(daysRaw) : 7, 1), 10);

    const allowedSensors = ['VIIRS_NOAA20_NRT', 'VIIRS_SNPP_NRT', 'MODIS_NRT'];
    const sensor = allowedSensors.includes(sensorRaw) ? sensorRaw : 'VIIRS_NOAA20_NRT';

    if (firmsKey) {
      if (!/^[a-zA-Z0-9]{16,64}$/.test(firmsKey)) {
        return sendJson(res, 400, { error: 'Format NASA FIRMS MAP_KEY tidak valid (harus 16-64 karakter alfanumerik)' });
      }

      const firmsUrl = `https://firms.modaps.eosdis.nasa.gov/api/country/csv/${encodeURIComponent(firmsKey)}/${sensor}/IDN/${days}`;
      const r = await fetch(firmsUrl, { signal: AbortSignal.timeout(9000) });
      const csvText = await r.text();

      if (!r.ok || csvText.toLowerCase().includes('invalid map_key') || csvText.trim().startsWith('<')) {
        return sendJson(res, 401, {
          error: 'NASA FIRMS menolak MAP_KEY atau sedang mengalami gangguan. Periksa kembali MAP_KEY Anda.',
          detail: csvText.slice(0, 180),
        });
      }

      const lines = csvText.trim().split('\n');
      if (lines.length <= 1) {
        return sendJson(res, 200, {
          mode: 'FIRMS_DIRECT',
          sensor,
          days,
          totalCount: 0,
          todayCount: 0,
          highConfCount: 0,
          nominalCount: 0,
          lowCount: 0,
          avgFrp: 0,
          dailyCounts: [],
          regions: [],
          hotspots: [],
          updatedAt: new Date().toISOString(),
        });
      }

      const headers = lines[0].split(',').map((h) => h.trim());
      const idxLat = headers.indexOf('latitude');
      const idxLon = headers.indexOf('longitude');
      const idxBright = headers.indexOf('bright_ti4') >= 0 ? headers.indexOf('bright_ti4') : headers.indexOf('brightness');
      const idxDate = headers.indexOf('acq_date');
      const idxTime = headers.indexOf('acq_time');
      const idxConf = headers.indexOf('confidence');
      const idxFrp = headers.indexOf('frp');
      const idxDayNight = headers.indexOf('daynight');

      const regionMap = new Map<string, { count: number; frpSum: number }>();
      const dailyMap = new Map<string, number>();
      const hotspots: any[] = [];

      let highConfCount = 0;
      let nominalCount = 0;
      let lowCount = 0;
      let frpTotal = 0;
      const latestDate = lines[1]?.split(',')[idxDate]?.trim() || new Date().toISOString().slice(0, 10);
      let todayCount = 0;

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',');
        if (cols.length < 4) continue;
        const lat = parseFloat(cols[idxLat]);
        const lon = parseFloat(cols[idxLon]);
        if (Number.isNaN(lat) || Number.isNaN(lon)) continue;

        const confRaw = (cols[idxConf] || '').trim().toLowerCase();
        const isHigh = confRaw === 'h' || confRaw === 'high' || Number(confRaw) >= 80;
        const isLow = confRaw === 'l' || confRaw === 'low' || (Number(confRaw) > 0 && Number(confRaw) < 30);
        if (isHigh) highConfCount++;
        else if (isLow) lowCount++;
        else nominalCount++;

        const frp = parseFloat(cols[idxFrp]) || 0;
        frpTotal += frp;

        const acqDate = (cols[idxDate] || '').trim();
        if (acqDate) {
          dailyMap.set(acqDate, (dailyMap.get(acqDate) || 0) + 1);
          if (acqDate === latestDate) todayCount++;
        }

        const region = classifyIndonesiaRegion(lat, lon);
        const rStat = regionMap.get(region) || { count: 0, frpSum: 0 };
        rStat.count++;
        rStat.frpSum += frp;
        regionMap.set(region, rStat);

        if (hotspots.length < 300) {
          hotspots.push({
            id: i,
            lat,
            lon,
            bright: parseFloat(cols[idxBright]) || 0,
            frp,
            acqDate,
            acqTime: (cols[idxTime] || '').trim(),
            daynight: (cols[idxDayNight] || '').trim(),
            conf: isHigh ? 'Tinggi' : isLow ? 'Rendah' : 'Nominal',
            region,
          });
        }
      }

      const totalCount = lines.length - 1;
      const dailyCounts = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, count]) => ({ day: day.slice(5), fullDate: day, count }));

      const regions = Array.from(regionMap.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .map(([name, val]) => ({
          name,
          count: val.count,
          pct: totalCount > 0 ? Math.max(1, Math.round((val.count / totalCount) * 100)) : 0,
          sub: `Total FRP ${val.frpSum.toFixed(1)} MW`,
        }));

      return sendJson(res, 200, {
        mode: 'FIRMS_DIRECT',
        sensor,
        days,
        totalCount,
        todayCount,
        highConfCount,
        nominalCount,
        lowCount,
        avgFrp: totalCount > 0 ? Number((frpTotal / totalCount).toFixed(1)) : 0,
        dailyCounts,
        regions,
        hotspots,
        updatedAt: new Date().toISOString(),
      });
    }

    const cachedEonet = getCached(`karhutla_eonet_${days}`);
    if (cachedEonet) return sendJson(res, 200, cachedEonet);

    const eonetRes = await fetch(
      `https://eonet.gsfc.nasa.gov/api/v3/events?category=wildfires&limit=100`,
      { signal: AbortSignal.timeout(9000) }
    );
    if (!eonetRes.ok) {
      throw new Error(`NASA EONET HTTP ${eonetRes.status}`);
    }
    const eonetJson: any = await eonetRes.json();
    const events: any[] = Array.isArray(eonetJson?.events) ? eonetJson.events : [];

    const hotspots: any[] = [];
    const dailyMap = new Map<string, number>();
    const regionMap = new Map<string, { count: number }>();

    for (const ev of events) {
      const geoms: any[] = Array.isArray(ev.geometry) ? ev.geometry : [];
      const lastGeom = geoms[geoms.length - 1];
      if (!lastGeom || !Array.isArray(lastGeom.coordinates) || lastGeom.coordinates.length < 2) continue;
      const [lon, lat] = lastGeom.coordinates;
      const dateStr = typeof lastGeom.date === 'string' ? lastGeom.date.slice(0, 10) : '';

      const isIndonesia = lat >= -11 && lat <= 6 && lon >= 95 && lon <= 141;
      const isSea = lat >= -11 && lat <= 22 && lon >= 92 && lon <= 145;
      const regionName = isIndonesia
        ? classifyIndonesiaRegion(lat, lon)
        : isSea
        ? 'Asia Tenggara'
        : 'Global (NASA EONET)';

      if (dateStr) {
        dailyMap.set(dateStr, (dailyMap.get(dateStr) || 0) + 1);
      }

      const reg = regionMap.get(regionName) || { count: 0 };
      reg.count += 1;
      regionMap.set(regionName, reg);

      hotspots.push({
        id: ev.id,
        lat,
        lon,
        title: ev.title,
        acqDate: dateStr,
        acqTime: typeof lastGeom.date === 'string' ? lastGeom.date.slice(11, 16) : '',
        conf: 'NASA EONET Verified',
        frp: lastGeom.magnitudeValue || null,
        frpUnit: lastGeom.magnitudeUnit || '',
        region: regionName,
        isIndonesia,
        link: ev.link,
      });
    }

    const totalCount = hotspots.length;
    const idnCount = hotspots.filter((h) => h.isIndonesia).length;
    const latestDate = Array.from(dailyMap.keys()).sort().pop() || '';
    const todayCount = latestDate ? dailyMap.get(latestDate) || 0 : 0;

    const dailyCounts = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([day, count]) => ({ day: day.slice(5), fullDate: day, count }));

    const regions = Array.from(regionMap.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .map(([name, val]) => ({
        name,
        count: val.count,
        pct: totalCount > 0 ? Math.max(1, Math.round((val.count / totalCount) * 100)) : 0,
        sub: 'Event aktif NASA EONET v3',
      }));

    const payload = {
      mode: 'NASA_EONET_PUBLIC',
      sensor: 'NASA EONET v3 (Wildfires)',
      days,
      totalCount,
      idnCount,
      todayCount,
      highConfCount: totalCount,
      nominalCount: 0,
      lowCount: 0,
      avgFrp: 0,
      dailyCounts,
      regions,
      hotspots,
      updatedAt: new Date().toISOString(),
    };

    setCached(`karhutla_eonet_${days}`, payload, 180_000);
    return sendJson(res, 200, payload);
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal mengambil data Karhutla NASA' });
  }
}

async function handleGempa(res: ServerResponse) {
  try {
    const cached = getCached('bmkg_gempa');
    if (cached) return sendJson(res, 200, cached);

    const [autoRes, terkiniRes, dirasakanRes] = await Promise.all([
      fetch('https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json', { signal: AbortSignal.timeout(8000) }),
      fetch('https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json', { signal: AbortSignal.timeout(8000) }),
      fetch('https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json', { signal: AbortSignal.timeout(8000) }),
    ]);

    const autoJson: any = autoRes.ok ? await autoRes.json() : null;
    const terkiniJson: any = terkiniRes.ok ? await terkiniRes.json() : null;
    const dirasakanJson: any = dirasakanRes.ok ? await dirasakanRes.json() : null;

    const latest = autoJson?.Infogempa?.gempa || null;
    const m5List = Array.isArray(terkiniJson?.Infogempa?.gempa) ? terkiniJson.Infogempa.gempa : [];
    const feltList = Array.isArray(dirasakanJson?.Infogempa?.gempa) ? dirasakanJson.Infogempa.gempa : [];

    const payload = {
      updatedAt: new Date().toISOString(),
      latest: latest
        ? {
            ...latest,
            shakemapUrl: latest.Shakemap ? `https://data.bmkg.go.id/DataMKG/TEWS/${latest.Shakemap}` : null,
          }
        : null,
      m5List,
      feltList,
    };

    setCached('bmkg_gempa', payload, 60_000);
    return sendJson(res, 200, payload);
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal mengambil data real-time dari BMKG' });
  }
}

async function handleCctvSearch(req: IncomingMessage, searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const q = String(searchParams.get('q') || 'CCTV Indonesia Live').trim();
    const ytKey = getHeader(req, 'x-yt-key');

    if (ytKey) {
      if (!/^[a-zA-Z0-9_-]{20,80}$/.test(ytKey)) {
        return sendJson(res, 400, { error: 'Format YouTube API key tidak valid' });
      }
      const apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&eventType=live&maxResults=8&q=${encodeURIComponent(
        `CCTV ${q} live`
      )}&key=${encodeURIComponent(ytKey)}`;
      const r = await fetch(apiUrl, { signal: AbortSignal.timeout(8000) });
      const data: any = await r.json();
      if (!r.ok) {
        return sendJson(res, r.status, { error: data?.error?.message || 'YouTube API error' });
      }
      const streams = (data.items || []).map((item: any) => ({
        videoId: item.id?.videoId,
        title: item.snippet?.title,
        channel: item.snippet?.channelTitle,
        thumbnail: item.snippet?.thumbnails?.high?.url,
        source: 'YouTube Data API v3',
      }));
      return sendJson(res, 200, { query: q, mode: 'API_KEY', streams });
    }

    const searchQuery = q.toLowerCase().includes('cctv') ? `${q} live` : `cctv ${q} live`;
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}&sp=EgJAAQ%253D%253D`;
    const r = await fetch(ytUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(8500),
    });
    const html = await r.text();

    const seen = new Set<string>();
    const streams: any[] = [];
    const regex = /"videoId":"([a-zA-Z0-9_-]{11})".*?"title":\{"runs":\[\{"text":"([^"]+)"\}/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null && streams.length < 8) {
      const videoId = match[1];
      const title = match[2]
        .replace(/\\u0026/g, '&')
        .replace(/\\"/g, '"');
      if (!seen.has(videoId)) {
        seen.add(videoId);
        streams.push({
          videoId,
          title,
          channel: 'YouTube Live Stream',
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          source: 'YouTube Public Live',
        });
      }
    }

    return sendJson(res, 200, { query: q, mode: 'PUBLIC_KEYLESS', streams });
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal mencari stream CCTV live' });
  }
}

async function handleIpLookup(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const rawTarget = String(searchParams.get('target') || '').trim();
    let target = rawTarget;

    if (target) {
      if (!net.isIP(target)) {
        const host = normalizeHostname(target);
        if (!host) {
          return sendJson(res, 400, { error: 'Masukkan alamat IPv4/IPv6 atau domain yang valid' });
        }
        const resolved = await dns.lookup(host);
        target = resolved.address;
      }
      if (isPrivateOrReservedIp(target)) {
        return sendJson(res, 400, { error: 'IP privat/lokal/reserved tidak dapat dilacak secara publik' });
      }
    }

    const endpoint = target ? `https://ipwho.is/${encodeURIComponent(target)}` : 'https://ipwho.is/';
    const [geoRes, rdnsRes] = await Promise.allSettled([
      fetch(endpoint, { signal: AbortSignal.timeout(7000) }).then((r) => r.json()),
      target ? dns.reverse(target) : Promise.resolve([]),
    ]);

    if (geoRes.status !== 'fulfilled' || !geoRes.value || geoRes.value.success === false) {
      return sendJson(res, 400, { error: (geoRes as any)?.value?.message || 'IP tidak ditemukan' });
    }

    const g = geoRes.value;
    const hostnames = rdnsRes.status === 'fulfilled' ? rdnsRes.value : [];

    return sendJson(res, 200, {
      ip: g.ip,
      type: g.type,
      continent: g.continent,
      country: g.country,
      countryCode: g.country_code,
      flag: g.flag?.emoji || '',
      region: g.region,
      city: g.city,
      postal: g.postal,
      lat: g.latitude,
      lon: g.longitude,
      timezone: g.timezone?.id,
      utcOffset: g.timezone?.utc,
      isp: g.connection?.isp || '-',
      org: g.connection?.org || '-',
      asn: g.connection?.asn ? `AS${g.connection.asn}` : '-',
      domain: g.connection?.domain || '-',
      reverseDns: hostnames,
      isEu: g.is_eu,
    });
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal melakukan IP lookup' });
  }
}

async function handleDomain(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const domain = normalizeHostname(String(searchParams.get('target') || ''));
    if (!domain) {
      return sendJson(res, 400, { error: 'Format domain tidak valid (contoh: bmkg.go.id)' });
    }

    await assertPublicHost(domain);

    const [aRec, aaaaRec, mxRec, nsRec, txtRec, tlsCert, rdapBase, subRes] = await Promise.allSettled([
      dns.resolve4(domain),
      dns.resolve6(domain),
      dns.resolveMx(domain),
      dns.resolveNs(domain),
      dns.resolveTxt(domain),
      inspectTlsCert(domain),
      getRdapServerForDomain(domain),
      fetch(`https://api.hackertarget.com/hostsearch/?q=${encodeURIComponent(domain)}`, {
        signal: AbortSignal.timeout(6000),
      }).then((r) => (r.ok ? r.text() : '')),
    ]);

    let rdapData: any = null;
    if (rdapBase.status === 'fulfilled' && rdapBase.value) {
      try {
        const rdapRes = await fetch(`${rdapBase.value}/domain/${encodeURIComponent(domain)}`, {
          headers: { 'User-Agent': 'BARAOSINT-Intel/2.0', Accept: 'application/rdap+json, application/json' },
          signal: AbortSignal.timeout(7000),
        });
        if (rdapRes.ok) {
          const raw: any = await rdapRes.json();
          const registrarEntity = Array.isArray(raw.entities)
            ? raw.entities.find((e: any) => Array.isArray(e.roles) && e.roles.includes('registrar'))
            : null;
          const registrarName =
            registrarEntity?.vcardArray?.[1]?.find((v: any) => v[0] === 'fn')?.[3] ||
            registrarEntity?.handle ||
            '-';
          const events = Array.isArray(raw.events) ? raw.events : [];
          rdapData = {
            ldhName: raw.ldhName || domain,
            registrar: registrarName,
            status: Array.isArray(raw.status) ? raw.status : [],
            created: events.find((e: any) => e.eventAction === 'registration')?.eventDate || null,
            expires: events.find((e: any) => e.eventAction === 'expiration')?.eventDate || null,
            updated: events.find((e: any) => e.eventAction === 'last changed')?.eventDate || null,
          };
        }
      } catch {
        // RDAP optional
      }
    }

    const subdomains: { host: string; ip: string }[] = [];
    if (subRes.status === 'fulfilled' && typeof subRes.value === 'string') {
      const text = subRes.value;
      if (!text.startsWith('error') && !text.startsWith('API count exceeded')) {
        for (const line of text.trim().split('\n').slice(0, 20)) {
          const [host, ip] = line.split(',');
          if (host && ip) subdomains.push({ host: host.trim(), ip: ip.trim() });
        }
      }
    }

    return sendJson(res, 200, {
      domain,
      a: aRec.status === 'fulfilled' ? aRec.value : [],
      aaaa: aaaaRec.status === 'fulfilled' ? aaaaRec.value : [],
      mx: mxRec.status === 'fulfilled' ? mxRec.value.sort((a, b) => a.priority - b.priority) : [],
      ns: nsRec.status === 'fulfilled' ? nsRec.value : [],
      txt: txtRec.status === 'fulfilled' ? txtRec.value.map((arr) => arr.join('')) : [],
      tls: tlsCert.status === 'fulfilled' ? tlsCert.value : null,
      rdap: rdapData,
      subdomains,
    });
  } catch (err: any) {
    return sendJson(res, 400, { error: err?.message || 'Gagal menganalisis domain' });
  }
}

async function handleEmail(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const email = String(searchParams.get('target') || '').trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return sendJson(res, 400, { error: 'Format alamat email tidak valid' });
    }

    const domain = normalizeHostname(email.split('@')[1]);
    if (!domain) {
      return sendJson(res, 400, { error: 'Domain email tidak valid' });
    }

    const md5Hash = crypto.createHash('md5').update(email).digest('hex');

    const [dispRes, mxRes, txtRes, dmarcRes, gravRes] = await Promise.allSettled([
      fetch(`https://disposable.debounce.io/?email=${encodeURIComponent(email)}`, {
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)),
      dns.resolveMx(domain),
      dns.resolveTxt(domain),
      dns.resolveTxt(`_dmarc.${domain}`),
      fetch(`https://www.gravatar.com/${md5Hash}.json`, {
        headers: { 'User-Agent': 'BARAOSINT-Intel/2.0' },
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)),
    ]);

    const mxRecords = mxRes.status === 'fulfilled' ? mxRes.value.sort((a, b) => a.priority - b.priority) : [];
    const txtList = txtRes.status === 'fulfilled' ? txtRes.value.map((r) => r.join('')) : [];
    const spf = txtList.find((t) => t.toLowerCase().startsWith('v=spf1')) || null;
    const dmarcList = dmarcRes.status === 'fulfilled' ? dmarcRes.value.map((r) => r.join('')) : [];
    const dmarc = dmarcList.find((t) => t.toLowerCase().startsWith('v=dmarc1')) || null;

    const disposableVal = dispRes.status === 'fulfilled' ? dispRes.value?.disposable : null;
    const isDisposable = disposableVal === 'true' || disposableVal === true;

    const gravEntry =
      gravRes.status === 'fulfilled' && Array.isArray(gravRes.value?.entry) ? gravRes.value.entry[0] : null;

    return sendJson(res, 200, {
      email,
      domain,
      syntaxValid: true,
      disposable: isDisposable,
      hasMx: mxRecords.length > 0,
      mx: mxRecords,
      spf,
      dmarc,
      gravatar: gravEntry
        ? {
            displayName: gravEntry.displayName || gravEntry.preferredUsername,
            profileUrl: gravEntry.profileUrl,
            avatarUrl: gravEntry.thumbnailUrl,
            aboutMe: gravEntry.aboutMe || null,
          }
        : null,
      md5Hash,
    });
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal menganalisis email' });
  }
}

async function handleUsername(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const username = String(searchParams.get('target') || '').trim();
    if (!username || !/^[a-zA-Z0-9_.-]{1,40}$/.test(username)) {
      return sendJson(res, 400, {
        error: 'Username hanya boleh berisi huruf, angka, titik, garis bawah, atau strip (maks 40 karakter)',
      });
    }

    const u = encodeURIComponent(username);
    const headers = { 'User-Agent': 'BARAOSINT-Intel/2.0' };

    const checks = [
      fetch(`https://api.github.com/users/${u}`, { headers, signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          if (!r.ok) return { name: 'GitHub', url: `https://github.com/${u}`, found: false, details: `Tidak ditemukan (HTTP ${r.status})` };
          const d: any = await r.json();
          return {
            name: 'GitHub',
            url: d.html_url,
            found: true,
            details: `${d.public_repos ?? 0} repo • ${d.followers ?? 0} followers`,
            avatar: d.avatar_url,
          };
        }),
      fetch(`https://gitlab.com/api/v4/users?username=${u}`, { headers, signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          if (!r.ok) return { name: 'GitLab', url: `https://gitlab.com/${u}`, found: false, details: `HTTP ${r.status}` };
          const d: any = await r.json();
          if (!Array.isArray(d) || d.length === 0) return { name: 'GitLab', url: `https://gitlab.com/${u}`, found: false, details: 'Tidak ditemukan' };
          return {
            name: 'GitLab',
            url: d[0].web_url,
            found: true,
            details: `Nama: ${d[0].name || username} • Status: ${d[0].state}`,
            avatar: d[0].avatar_url,
          };
        }),
      fetch(`https://dev.to/api/users/by_username?url=${u}`, { headers, signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          if (!r.ok) return { name: 'Dev.to', url: `https://dev.to/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Dev.to',
            url: `https://dev.to/${d.username}`,
            found: true,
            details: `${d.name || username} • Bergabung ${d.joined_at || '-'}`,
            avatar: d.profile_image,
          };
        }),
      fetch(`https://hacker-news.firebaseio.com/v0/user/${u}.json`, { signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          const d: any = r.ok ? await r.json() : null;
          if (!d || !d.id) return { name: 'HackerNews', url: `https://news.ycombinator.com/user?id=${u}`, found: false, details: 'Tidak ditemukan' };
          return {
            name: 'HackerNews',
            url: `https://news.ycombinator.com/user?id=${d.id}`,
            found: true,
            details: `Karma: ${d.karma ?? 0} • Submissions: ${d.submitted?.length ?? 0}`,
          };
        }),
      fetch(`https://keybase.io/_/api/1.0/user/lookup.json?usernames=${u}`, { headers, signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          const d: any = r.ok ? await r.json() : null;
          const user = d?.them?.[0];
          if (!user) return { name: 'Keybase', url: `https://keybase.io/${u}`, found: false, details: 'Tidak ditemukan' };
          return {
            name: 'Keybase',
            url: `https://keybase.io/${u}`,
            found: true,
            details: `Nama: ${user.profile?.full_name || username}`,
            avatar: user.pictures?.primary?.url,
          };
        }),
      fetch(`https://hub.docker.com/v2/users/${u}/`, { headers, signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          if (!r.ok) return { name: 'Docker Hub', url: `https://hub.docker.com/u/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Docker Hub',
            url: `https://hub.docker.com/u/${u}`,
            found: true,
            details: `Tipe: ${d.type || 'User'} • Bergabung: ${(d.date_joined || '').slice(0, 10)}`,
          };
        }),
      fetch(`https://api.chess.com/pub/player/${u}`, { headers, signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          if (!r.ok) return { name: 'Chess.com', url: `https://www.chess.com/member/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Chess.com',
            url: d.url,
            found: true,
            details: `Status: ${d.status || 'basic'} • Followers: ${d.followers ?? 0}`,
            avatar: d.avatar,
          };
        }),
      fetch(`https://lichess.org/api/user/${u}`, { headers, signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          if (!r.ok) return { name: 'Lichess', url: `https://lichess.org/@/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Lichess',
            url: d.url || `https://lichess.org/@/${u}`,
            found: true,
            details: `Games: ${d.count?.all ?? 0} • Rapid: ${d.perfs?.rapid?.rating ?? '-'}`,
          };
        }),
      fetch(`https://api.mojang.com/users/profiles/minecraft/${u}`, { headers, signal: AbortSignal.timeout(5000) })
        .then(async (r) => {
          if (!r.ok) return { name: 'Minecraft (Mojang)', url: `https://namemc.com/profile/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Minecraft (Mojang)',
            url: `https://namemc.com/profile/${d.id}`,
            found: true,
            details: `UUID: ${d.id}`,
          };
        }),
      fetch('https://users.roblox.com/v1/usernames/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
        signal: AbortSignal.timeout(5000),
      }).then(async (r) => {
        const d: any = r.ok ? await r.json() : null;
        const user = d?.data?.[0];
        if (!user) return { name: 'Roblox', url: `https://www.roblox.com/search/users?keyword=${u}`, found: false, details: 'Tidak ditemukan' };
        return {
          name: 'Roblox',
          url: `https://www.roblox.com/users/${user.id}/profile`,
          found: true,
          details: `ID: ${user.id} • Display: ${user.displayName}`,
        };
      }),
    ];

    const settled = await Promise.allSettled(checks);
    const platforms = settled.map((s, i) => {
      if (s.status === 'fulfilled') return s.value;
      return { name: `Platform #${i + 1}`, url: '#', found: false, details: 'Timeout / gagal terhubung' };
    });

    return sendJson(res, 200, {
      username,
      foundCount: platforms.filter((p) => p.found).length,
      totalChecked: platforms.length,
      platforms,
    });
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal memeriksa username' });
  }
}

async function handleGame(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const game = String(searchParams.get('game') || 'roblox').toLowerCase();
    const target = String(searchParams.get('target') || '').trim();
    if (!target || !/^[a-zA-Z0-9_.-]{1,40}$/.test(target)) {
      return sendJson(res, 400, { error: 'Username / Account ID game tidak valid' });
    }

    const headers = { 'User-Agent': 'BARAOSINT-Intel/2.0' };

    if (game === 'roblox') {
      const r = await fetch('https://users.roblox.com/v1/usernames/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ usernames: [target], excludeBannedUsers: false }),
        signal: AbortSignal.timeout(7000),
      });
      const d: any = await r.json();
      const user = d?.data?.[0];
      if (!user) return sendJson(res, 404, { error: `Username Roblox "${target}" tidak ditemukan` });

      const detailRes = await fetch(`https://users.roblox.com/v1/users/${user.id}`, { headers, signal: AbortSignal.timeout(6000) });
      const detail: any = detailRes.ok ? await detailRes.json() : {};

      return sendJson(res, 200, {
        game: 'Roblox',
        id: String(user.id),
        username: user.name,
        displayName: user.displayName,
        verified: !!user.hasVerifiedBadge,
        banned: !!detail.isBanned,
        created: detail.created ? detail.created.slice(0, 10) : '-',
        description: detail.description || '-',
        profileUrl: `https://www.roblox.com/users/${user.id}/profile`,
      });
    }

    if (game === 'minecraft') {
      const r = await fetch(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(target)}`, {
        headers,
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) return sendJson(res, 404, { error: `Player Minecraft "${target}" tidak ditemukan` });
      const d: any = await r.json();
      return sendJson(res, 200, {
        game: 'Minecraft (Java Edition)',
        id: d.id,
        username: d.name,
        displayName: d.name,
        verified: true,
        banned: false,
        created: 'Terverifikasi Mojang API',
        description: `Skin Texture URL: https://mc-heads.net/avatar/${d.id}`,
        profileUrl: `https://namemc.com/profile/${d.id}`,
        avatar: `https://mc-heads.net/avatar/${d.id}/96`,
      });
    }

    if (game === 'chess') {
      const r = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(target.toLowerCase())}`, {
        headers,
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) return sendJson(res, 404, { error: `Akun Chess.com "${target}" tidak ditemukan` });
      const d: any = await r.json();
      return sendJson(res, 200, {
        game: 'Chess.com',
        id: String(d.player_id),
        username: d.username,
        displayName: d.name || d.username,
        verified: d.verified || false,
        banned: d.status === 'closed:fair_play_violations',
        created: d.joined ? new Date(d.joined * 1000).toISOString().slice(0, 10) : '-',
        description: `Status: ${d.status} • Followers: ${d.followers ?? 0} • Negara: ${d.country?.split('/').pop() || '-'}`,
        profileUrl: d.url,
        avatar: d.avatar,
      });
    }

    if (game === 'lichess') {
      const r = await fetch(`https://lichess.org/api/user/${encodeURIComponent(target)}`, {
        headers,
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) return sendJson(res, 404, { error: `Akun Lichess "${target}" tidak ditemukan` });
      const d: any = await r.json();
      return sendJson(res, 200, {
        game: 'Lichess',
        id: d.id,
        username: d.username,
        displayName: d.profile?.realName || d.username,
        verified: !!d.verified,
        banned: !!d.tosViolation,
        created: d.createdAt ? new Date(d.createdAt).toISOString().slice(0, 10) : '-',
        description: `Total Game: ${d.count?.all ?? 0} • Blitz: ${d.perfs?.blitz?.rating ?? '-'} • Rapid: ${d.perfs?.rapid?.rating ?? '-'}`,
        profileUrl: d.url || `https://lichess.org/@/${d.username}`,
      });
    }

    if (game === 'opendota') {
      if (!/^[0-9]+$/.test(target)) {
        return sendJson(res, 400, {
          error: 'Untuk Dota 2 / OpenDota masukkan Steam32 Account ID numerik (contoh: 70388657)',
        });
      }
      const r = await fetch(`https://api.opendota.com/api/players/${encodeURIComponent(target)}`, {
        headers,
        signal: AbortSignal.timeout(7000),
      });
      const d: any = await r.json();
      if (!r.ok || !d?.profile) {
        return sendJson(res, 404, { error: `Akun OpenDota ID "${target}" tidak ditemukan atau profil privat` });
      }
      return sendJson(res, 200, {
        game: 'Dota 2 (OpenDota)',
        id: String(d.profile.account_id),
        username: d.profile.personaname,
        displayName: d.profile.personaname,
        verified: !!d.profile.plus,
        banned: false,
        created: d.profile.last_login ? d.profile.last_login.slice(0, 10) : '-',
        description: `Rank Tier: ${d.rank_tier ?? 'Uncalibrated'} • Negara: ${d.profile.loccountrycode || '-'}`,
        profileUrl: d.profile.profileurl,
        avatar: d.profile.avatarfull,
      });
    }

    return sendJson(res, 400, { error: 'Platform game tidak didukung' });
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal memeriksa akun game' });
  }
}

async function handleSecurityLab(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    let domain = normalizeHostname(String(searchParams.get('target') || ''));
    if (!domain) {
      return sendJson(res, 400, { error: 'Masukkan nama domain yang valid (contoh: bmkg.go.id)' });
    }

    let currentUrl = `https://${domain}`;
    let resolvedIp = await assertPublicHost(domain);
    let httpRes = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': 'BARAOSINT-SecurityLab/2.0' },
      signal: AbortSignal.timeout(7000),
    });

    for (let hop = 0; hop < 3 && httpRes.status >= 300 && httpRes.status < 400; hop++) {
      const loc = httpRes.headers.get('location');
      if (!loc) break;
      const nextUrl = new URL(loc, currentUrl);
      if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') break;
      const nextHost = normalizeHostname(nextUrl.hostname);
      if (!nextHost) break;
      resolvedIp = await assertPublicHost(nextHost);
      domain = nextHost;
      currentUrl = nextUrl.toString();
      httpRes = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'BARAOSINT-SecurityLab/2.0' },
        signal: AbortSignal.timeout(7000),
      });
    }

    const tlsCert = await inspectTlsCert(domain);

    const h = httpRes.headers;
    const checks = [
      {
        header: 'Strict-Transport-Security (HSTS)',
        key: 'strict-transport-security',
        val: h.get('strict-transport-security'),
        weight: 20,
      },
      {
        header: 'Content-Security-Policy (CSP)',
        key: 'content-security-policy',
        val: h.get('content-security-policy'),
        weight: 25,
      },
      {
        header: 'X-Frame-Options',
        key: 'x-frame-options',
        val: h.get('x-frame-options'),
        weight: 15,
      },
      {
        header: 'X-Content-Type-Options',
        key: 'x-content-type-options',
        val: h.get('x-content-type-options'),
        weight: 15,
      },
      {
        header: 'Referrer-Policy',
        key: 'referrer-policy',
        val: h.get('referrer-policy'),
        weight: 15,
      },
      {
        header: 'Permissions-Policy',
        key: 'permissions-policy',
        val: h.get('permissions-policy'),
        weight: 10,
      },
    ].map((c) => ({
      header: c.header,
      present: Boolean(c.val),
      status: c.val ? 'PASS' : 'MISSING',
      val: c.val || 'Header tidak dikonfigurasi pada respons server',
      weight: c.weight,
    }));

    const score = checks.reduce((acc, c) => acc + (c.present ? c.weight : 0), 0);
    const grade = score >= 90 ? 'A+' : score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 40 ? 'C' : 'D';

    return sendJson(res, 200, {
      domain,
      resolvedIp,
      statusCode: httpRes.status,
      server: h.get('server') || 'Hidden / Unknown',
      score,
      grade,
      checks,
      tls: tlsCert,
    });
  } catch (err: any) {
    return sendJson(res, 400, { error: err?.message || 'Gagal mengaudit header keamanan target' });
  }
}

function sanitizeSafeWebUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function handlePeopleGraph(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const username = String(searchParams.get('target') || '').trim();
    if (!username || !/^[a-zA-Z0-9_.-]{1,40}$/.test(username)) {
      return sendJson(res, 400, {
        error: 'Username hanya boleh berisi huruf, angka, titik, garis bawah, atau strip (maks 40 karakter)',
      });
    }

    const u = encodeURIComponent(username);
    const headers = { 'User-Agent': 'BARAOSINT-Intel/2.0' };

    let githubProfile: any = null;
    let gitlabProfile: any = null;
    let devtoProfile: any = null;

    const checks = [
      (async () => {
        try {
          const r = await fetch(`https://api.github.com/users/${u}`, { headers, signal: AbortSignal.timeout(5500) });
          if (!r.ok) {
            return { name: 'GitHub', url: `https://github.com/${u}`, found: false, details: `Tidak ditemukan (HTTP ${r.status})` };
          }
          const d: any = await r.json();
          githubProfile = {
            login: d.login || username,
            name: d.name || d.login || username,
            avatarUrl: sanitizeSafeWebUrl(d.avatar_url),
            bio: d.bio || null,
            location: d.location || null,
            followers: Number(d.followers ?? 0),
            following: Number(d.following ?? 0),
            publicRepos: Number(d.public_repos ?? 0),
            blog: sanitizeSafeWebUrl(d.blog),
            company: d.company || null,
            twitterUsername: d.twitter_username || null,
            createdAt: d.created_at || null,
            htmlUrl: sanitizeSafeWebUrl(d.html_url) || `https://github.com/${u}`,
          };
          return {
            name: 'GitHub',
            url: githubProfile.htmlUrl,
            found: true,
            details: `${githubProfile.publicRepos} repo • ${githubProfile.followers} followers`,
            avatar: githubProfile.avatarUrl,
          };
        } catch {
          return { name: 'GitHub', url: `https://github.com/${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://gitlab.com/api/v4/users?username=${u}`, { headers, signal: AbortSignal.timeout(5500) });
          if (!r.ok) return { name: 'GitLab', url: `https://gitlab.com/${u}`, found: false, details: `HTTP ${r.status}` };
          const d: any = await r.json();
          if (!Array.isArray(d) || d.length === 0) {
            return { name: 'GitLab', url: `https://gitlab.com/${u}`, found: false, details: 'Tidak ditemukan' };
          }
          gitlabProfile = {
            name: d[0].name || username,
            avatarUrl: sanitizeSafeWebUrl(d[0].avatar_url),
            webUrl: sanitizeSafeWebUrl(d[0].web_url) || `https://gitlab.com/${u}`,
            state: d[0].state || 'active',
          };
          return {
            name: 'GitLab',
            url: gitlabProfile.webUrl,
            found: true,
            details: `Nama: ${gitlabProfile.name} • Status: ${gitlabProfile.state}`,
            avatar: gitlabProfile.avatarUrl,
          };
        } catch {
          return { name: 'GitLab', url: `https://gitlab.com/${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://dev.to/api/users/by_username?url=${u}`, { headers, signal: AbortSignal.timeout(5500) });
          if (!r.ok) return { name: 'Dev.to', url: `https://dev.to/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          devtoProfile = {
            name: d.name || username,
            bio: d.summary || null,
            location: d.location || null,
            blog: sanitizeSafeWebUrl(d.website_url),
            avatarUrl: sanitizeSafeWebUrl(d.profile_image),
            joinedAt: d.joined_at || null,
          };
          return {
            name: 'Dev.to',
            url: `https://dev.to/${encodeURIComponent(d.username || username)}`,
            found: true,
            details: `${devtoProfile.name} • Bergabung ${d.joined_at || '-'}`,
            avatar: devtoProfile.avatarUrl,
          };
        } catch {
          return { name: 'Dev.to', url: `https://dev.to/${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://hacker-news.firebaseio.com/v0/user/${u}.json`, { signal: AbortSignal.timeout(5500) });
          const d: any = r.ok ? await r.json() : null;
          if (!d || !d.id) {
            return { name: 'HackerNews', url: `https://news.ycombinator.com/user?id=${u}`, found: false, details: 'Tidak ditemukan' };
          }
          return {
            name: 'HackerNews',
            url: `https://news.ycombinator.com/user?id=${encodeURIComponent(d.id)}`,
            found: true,
            details: `Karma: ${d.karma ?? 0} • Submissions: ${d.submitted?.length ?? 0}`,
          };
        } catch {
          return { name: 'HackerNews', url: `https://news.ycombinator.com/user?id=${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://keybase.io/_/api/1.0/user/lookup.json?usernames=${u}`, { headers, signal: AbortSignal.timeout(5500) });
          const d: any = r.ok ? await r.json() : null;
          const user = d?.them?.[0];
          if (!user) return { name: 'Keybase', url: `https://keybase.io/${u}`, found: false, details: 'Tidak ditemukan' };
          return {
            name: 'Keybase',
            url: `https://keybase.io/${u}`,
            found: true,
            details: `Nama: ${user.profile?.full_name || username}`,
            avatar: sanitizeSafeWebUrl(user.pictures?.primary?.url),
          };
        } catch {
          return { name: 'Keybase', url: `https://keybase.io/${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://hub.docker.com/v2/users/${u}/`, { headers, signal: AbortSignal.timeout(5500) });
          if (!r.ok) return { name: 'Docker Hub', url: `https://hub.docker.com/u/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Docker Hub',
            url: `https://hub.docker.com/u/${u}`,
            found: true,
            details: `Tipe: ${d.type || 'User'} • Bergabung: ${(d.date_joined || '').slice(0, 10)}`,
          };
        } catch {
          return { name: 'Docker Hub', url: `https://hub.docker.com/u/${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://api.chess.com/pub/player/${u}`, { headers, signal: AbortSignal.timeout(5500) });
          if (!r.ok) return { name: 'Chess.com', url: `https://www.chess.com/member/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Chess.com',
            url: sanitizeSafeWebUrl(d.url) || `https://www.chess.com/member/${u}`,
            found: true,
            details: `Status: ${d.status || 'basic'} • Followers: ${d.followers ?? 0}`,
            avatar: sanitizeSafeWebUrl(d.avatar),
          };
        } catch {
          return { name: 'Chess.com', url: `https://www.chess.com/member/${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://lichess.org/api/user/${u}`, { headers, signal: AbortSignal.timeout(5500) });
          if (!r.ok) return { name: 'Lichess', url: `https://lichess.org/@/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Lichess',
            url: sanitizeSafeWebUrl(d.url) || `https://lichess.org/@/${u}`,
            found: true,
            details: `Games: ${d.count?.all ?? 0} • Rapid: ${d.perfs?.rapid?.rating ?? '-'}`,
          };
        } catch {
          return { name: 'Lichess', url: `https://lichess.org/@/${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://api.mojang.com/users/profiles/minecraft/${u}`, { headers, signal: AbortSignal.timeout(5500) });
          if (!r.ok) return { name: 'Minecraft (Mojang)', url: `https://namemc.com/profile/${u}`, found: false, details: 'Tidak ditemukan' };
          const d: any = await r.json();
          return {
            name: 'Minecraft (Mojang)',
            url: `https://namemc.com/profile/${encodeURIComponent(d.id)}`,
            found: true,
            details: `UUID: ${d.id}`,
          };
        } catch {
          return { name: 'Minecraft (Mojang)', url: `https://namemc.com/profile/${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
      (async () => {
        try {
          const r = await fetch('https://users.roblox.com/v1/usernames/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
            signal: AbortSignal.timeout(5500),
          });
          const d: any = r.ok ? await r.json() : null;
          const user = d?.data?.[0];
          if (!user) return { name: 'Roblox', url: `https://www.roblox.com/search/users?keyword=${u}`, found: false, details: 'Tidak ditemukan' };
          return {
            name: 'Roblox',
            url: `https://www.roblox.com/users/${encodeURIComponent(String(user.id))}/profile`,
            found: true,
            details: `ID: ${user.id} • Display: ${user.displayName}`,
          };
        } catch {
          return { name: 'Roblox', url: `https://www.roblox.com/search/users?keyword=${u}`, found: false, details: 'Timeout / gagal terhubung' };
        }
      })(),
    ];

    const platforms = await Promise.all(checks);

    const profile = {
      username,
      name: githubProfile?.name || gitlabProfile?.name || devtoProfile?.name || username,
      avatarUrl: githubProfile?.avatarUrl || gitlabProfile?.avatarUrl || devtoProfile?.avatarUrl || null,
      bio: githubProfile?.bio || devtoProfile?.bio || null,
      location: githubProfile?.location || devtoProfile?.location || null,
      followers: githubProfile ? githubProfile.followers : null,
      following: githubProfile ? githubProfile.following : null,
      publicRepos: githubProfile ? githubProfile.publicRepos : null,
      blog: githubProfile?.blog || devtoProfile?.blog || null,
      company: githubProfile?.company || null,
      createdAt: githubProfile?.createdAt || devtoProfile?.joinedAt || null,
      githubFound: Boolean(githubProfile),
      gitlabFound: Boolean(gitlabProfile),
      githubUrl: githubProfile?.htmlUrl || null,
    };

    return sendJson(res, 200, {
      username,
      searchedAt: new Date().toISOString(),
      profile,
      foundCount: platforms.filter((p) => p.found).length,
      totalChecked: platforms.length,
      platforms,
    });
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal melakukan People Search & Social Graph' });
  }
}

// --- Reverse Image Search, Email-to-Social Finder, & Dark Web Breach Scanner ---

function buildReverseImageEngineLinks(imageUrl: string) {
  const encoded = encodeURIComponent(imageUrl);
  return [
    { name: 'Google Lens', url: `https://lens.google.com/uploadbyurl?url=${encoded}`, note: 'Visual match & objek' },
    { name: 'Yandex Images', url: `https://yandex.com/images/search?rpt=imageview&url=${encoded}`, note: 'Wajah & sumber web' },
    {
      name: 'Bing Visual Search',
      url: `https://www.bing.com/images/search?view=detailv2&iss=sbi&form=SBIIRP&sbisrc=UrlPaste&q=imgurl:${encoded}`,
      note: 'Duplikat & variasi',
    },
    { name: 'TinEye', url: `https://tineye.com/search?url=${encoded}`, note: 'Riwayat domain gambar' },
    { name: 'SauceNAO', url: `https://saucenao.com/search.php?url=${encoded}`, note: 'Ilustrasi & sumber asli' },
    { name: 'IQDB', url: `https://iqdb.org/?url=${encoded}`, note: 'Multi-board archive' },
  ];
}

async function queryWikimediaBySha1(sha1: string): Promise<any[]> {
  try {
    const r = await fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&list=allimages&aisha1=${encodeURIComponent(sha1)}&aiprop=url|size|mime|timestamp|user&format=json`,
      { headers: { 'User-Agent': 'BARAOSINT-Intel/2.0' }, signal: AbortSignal.timeout(5000) }
    );
    if (!r.ok) return [];
    const data: any = await r.json();
    const list = Array.isArray(data?.query?.allimages) ? data.query.allimages : [];
    return list.map((img: any) => ({
      title: img.name || img.title || 'Wikimedia File',
      url: sanitizeSafeWebUrl(img.descriptionurl) || sanitizeSafeWebUrl(img.url),
      imageUrl: sanitizeSafeWebUrl(img.url),
      mime: img.mime || null,
      width: img.width || null,
      height: img.height || null,
      user: img.user || null,
      timestamp: img.timestamp || null,
    }));
  } catch {
    return [];
  }
}

async function fetchPublicImageSafe(rawUrl: string): Promise<{
  finalUrl: string;
  contentType: string;
  bytes: Buffer;
}> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop < 3; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Hanya URL HTTP/HTTPS yang diizinkan.');
    }
    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
      throw new Error('Hanya port HTTP/HTTPS standar (80/443) yang diizinkan.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('URL tidak boleh mengandung kredensial.');
    }
    const hostname = normalizeHostname(parsed.hostname);
    if (!hostname) {
      throw new Error('Hostname URL gambar tidak valid.');
    }
    await assertPublicHost(hostname);

    const res = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'BARAOSINT-Intel/2.0',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(6500),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error(`Redirect kosong (HTTP ${res.status})`);
      currentUrl = new URL(loc, parsed).toString();
      continue;
    }

    if (!res.ok) {
      throw new Error(`Server gambar merespons HTTP ${res.status}`);
    }

    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) {
      throw new Error(`URL bukan file gambar (Content-Type: ${contentType || 'unknown'})`);
    }

    const contentLen = Number(res.headers.get('content-length') || 0);
    if (contentLen > 8 * 1024 * 1024) {
      throw new Error('Ukuran gambar melebihi batas 8 MB.');
    }

    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength > 8 * 1024 * 1024) {
      throw new Error('Ukuran gambar melebihi batas 8 MB.');
    }

    return {
      finalUrl: parsed.toString(),
      contentType,
      bytes: Buffer.from(arrBuf),
    };
  }
  throw new Error('Terlalu banyak redirect saat mengambil gambar.');
}

async function handleReverseImage(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const sha1Param = String(searchParams.get('sha1') || '').trim().toLowerCase();
    if (sha1Param) {
      if (!/^[a-f0-9]{40}$/.test(sha1Param)) {
        return sendJson(res, 400, { error: 'Format hash SHA-1 tidak valid (harus 40 karakter hex).' });
      }
      const wikimediaMatches = await queryWikimediaBySha1(sha1Param);
      return sendJson(res, 200, {
        mode: 'SHA1_LOOKUP',
        sha1: sha1Param,
        wikimediaMatches,
        checkedAt: new Date().toISOString(),
      });
    }

    const rawUrl = String(searchParams.get('url') || '').trim();
    const safeUrl = sanitizeSafeWebUrl(rawUrl);
    if (!safeUrl) {
      return sendJson(res, 400, { error: 'Masukkan URL gambar HTTP/HTTPS yang valid.' });
    }

    const fetched = await fetchPublicImageSafe(safeUrl);
    const sha256 = crypto.createHash('sha256').update(fetched.bytes).digest('hex');
    const sha1 = crypto.createHash('sha1').update(fetched.bytes).digest('hex');
    const wikimediaMatches = await queryWikimediaBySha1(sha1);

    return sendJson(res, 200, {
      mode: 'URL_INSPECT',
      imageUrl: fetched.finalUrl,
      contentType: fetched.contentType,
      sizeBytes: fetched.bytes.byteLength,
      sha256,
      sha1,
      wikimediaMatches,
      engines: buildReverseImageEngineLinks(fetched.finalUrl),
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return sendJson(res, 400, { error: err?.message || 'Gagal menganalisis URL gambar' });
  }
}

function detectMailProvider(mxRecords: Array<{ exchange: string; priority: number }>): string {
  const joined = mxRecords.map((m) => m.exchange.toLowerCase()).join(' ');
  if (!joined) return 'Tidak ada MX Record';
  if (joined.includes('google.com') || joined.includes('googlemail.com')) return 'Google Workspace / Gmail';
  if (joined.includes('outlook.com') || joined.includes('protection.outlook.com')) return 'Microsoft 365 / Outlook';
  if (joined.includes('protonmail.ch') || joined.includes('proton.ch')) return 'Proton Mail';
  if (joined.includes('zoho.com') || joined.includes('zoho.eu')) return 'Zoho Mail';
  if (joined.includes('yahoodns.net')) return 'Yahoo Mail';
  if (joined.includes('icloud.com') || joined.includes('me.com')) return 'Apple iCloud Mail';
  if (joined.includes('yandex.net') || joined.includes('yandex.ru')) return 'Yandex Mail';
  if (joined.includes('secureserver.net')) return 'GoDaddy Mail';
  if (joined.includes('cloudflare.net')) return 'Cloudflare Email Routing';
  return `Custom MX (${mxRecords[0].exchange})`;
}

async function handleEmailSocial(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const email = String(searchParams.get('target') || '').trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return sendJson(res, 400, { error: 'Masukkan alamat email yang valid (contoh: target@domain.com).' });
    }

    const [localPart, rawDomain] = email.split('@');
    const domain = normalizeHostname(rawDomain);
    if (!domain) {
      return sendJson(res, 400, { error: 'Domain email tidak valid.' });
    }

    const md5Hash = crypto.createHash('md5').update(email).digest('hex');
    const headers = { 'User-Agent': 'BARAOSINT-Intel/2.0' };
    const encodedEmail = encodeURIComponent(email);
    const validHandle = /^[a-zA-Z0-9_.-]{2,40}$/.test(localPart);
    const u = encodeURIComponent(localPart);

    const directChecks = [
      (async () => {
        try {
          const r = await fetch(`https://www.gravatar.com/${md5Hash}.json`, {
            headers,
            signal: AbortSignal.timeout(5500),
          });
          if (!r.ok) {
            return {
              platform: 'Gravatar',
              found: false,
              matchType: 'email',
              url: `https://gravatar.com/${md5Hash}`,
              details: 'Tidak terdaftar di Gravatar',
              avatar: null,
              linkedAccounts: [] as any[],
            };
          }
          const data: any = await r.json();
          const entry = Array.isArray(data?.entry) ? data.entry[0] : null;
          if (!entry) {
            return {
              platform: 'Gravatar',
              found: false,
              matchType: 'email',
              url: `https://gravatar.com/${md5Hash}`,
              details: 'Profil tidak ditemukan',
              avatar: null,
              linkedAccounts: [] as any[],
            };
          }
          const linkedAccounts = Array.isArray(entry.accounts)
            ? entry.accounts
                .map((acc: any) => ({
                  platform: acc.shortname || acc.domain || 'Linked Account',
                  username: acc.username || acc.display || '',
                  url: sanitizeSafeWebUrl(acc.url),
                }))
                .filter((a: any) => a.url)
            : [];
          return {
            platform: 'Gravatar',
            found: true,
            matchType: 'email',
            displayName: entry.displayName || entry.preferredUsername || localPart,
            url: sanitizeSafeWebUrl(entry.profileUrl) || `https://gravatar.com/${md5Hash}`,
            details: `${entry.displayName || entry.preferredUsername || 'Profil Aktif'}${
              linkedAccounts.length ? ` • ${linkedAccounts.length} akun tertaut` : ''
            }`,
            avatar: sanitizeSafeWebUrl(entry.thumbnailUrl),
            location: entry.currentLocation || null,
            aboutMe: entry.aboutMe || null,
            linkedAccounts,
          };
        } catch {
          return {
            platform: 'Gravatar',
            found: false,
            matchType: 'email',
            url: `https://gravatar.com/${md5Hash}`,
            details: 'Timeout / gagal terhubung',
            avatar: null,
            linkedAccounts: [] as any[],
          };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(
            `https://api.github.com/search/users?q=${encodedEmail}+in:email`,
            { headers, signal: AbortSignal.timeout(5500) }
          );
          if (!r.ok) {
            return {
              platform: 'GitHub (Email Match)',
              found: false,
              matchType: 'email',
              url: `https://github.com/search?q=${encodedEmail}&type=users`,
              details: `Rate limit / HTTP ${r.status}`,
              avatar: null,
            };
          }
          const data: any = await r.json();
          const item = Array.isArray(data?.items) ? data.items[0] : null;
          if (!item) {
            return {
              platform: 'GitHub (Email Match)',
              found: false,
              matchType: 'email',
              url: `https://github.com/search?q=${encodedEmail}&type=users`,
              details: 'Email tidak terekspos publik di GitHub',
              avatar: null,
            };
          }
          return {
            platform: 'GitHub (Email Match)',
            found: true,
            matchType: 'email',
            displayName: item.login,
            url: sanitizeSafeWebUrl(item.html_url),
            details: `Username: @${item.login} • ID: ${item.id}`,
            avatar: sanitizeSafeWebUrl(item.avatar_url),
          };
        } catch {
          return {
            platform: 'GitHub (Email Match)',
            found: false,
            matchType: 'email',
            url: `https://github.com/search?q=${encodedEmail}&type=users`,
            details: 'Timeout / gagal terhubung',
            avatar: null,
          };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://www.duolingo.com/2017-06-30/users?email=${encodedEmail}`, {
            headers,
            signal: AbortSignal.timeout(5500),
          });
          if (!r.ok) {
            return {
              platform: 'Duolingo',
              found: false,
              matchType: 'email',
              url: 'https://www.duolingo.com',
              details: `HTTP ${r.status}`,
              avatar: null,
            };
          }
          const data: any = await r.json();
          const user = Array.isArray(data?.users) ? data.users[0] : null;
          if (!user) {
            return {
              platform: 'Duolingo',
              found: false,
              matchType: 'email',
              url: 'https://www.duolingo.com',
              details: 'Email tidak terdaftar',
              avatar: null,
            };
          }
          const pictureUrl = user.picture
            ? sanitizeSafeWebUrl(
                String(user.picture).startsWith('//') ? `https:${user.picture}/xlarge` : user.picture
              )
            : null;
          return {
            platform: 'Duolingo',
            found: true,
            matchType: 'email',
            displayName: user.name || user.username,
            url: `https://www.duolingo.com/profile/${encodeURIComponent(user.username || '')}`,
            details: `@${user.username} • Total XP: ${user.totalXp ?? 0}`,
            avatar: pictureUrl,
          };
        } catch {
          return {
            platform: 'Duolingo',
            found: false,
            matchType: 'email',
            url: 'https://www.duolingo.com',
            details: 'Timeout / gagal terhubung',
            avatar: null,
          };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(
            `https://api.protonmail.ch/pks/lookup?op=index&search=${encodedEmail}`,
            { headers, signal: AbortSignal.timeout(5500) }
          );
          const text = r.ok ? await r.text() : '';
          const pubMatch = text.match(/^pub:([a-fA-F0-9]+):/m);
          if (!pubMatch) {
            return {
              platform: 'Proton PGP Keyserver',
              found: false,
              matchType: 'email',
              url: `https://api.protonmail.ch/pks/lookup?op=index&search=${encodedEmail}`,
              details: 'Kunci PGP Proton tidak ditemukan',
              avatar: null,
            };
          }
          return {
            platform: 'Proton PGP Keyserver',
            found: true,
            matchType: 'email',
            url: `https://api.protonmail.ch/pks/lookup?op=get&search=${encodedEmail}`,
            details: `PGP Fingerprint: ${pubMatch[1].slice(0, 16)}...`,
            avatar: null,
          };
        } catch {
          return {
            platform: 'Proton PGP Keyserver',
            found: false,
            matchType: 'email',
            url: 'https://proton.me',
            details: 'Timeout / gagal terhubung',
            avatar: null,
          };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(`https://keys.openpgp.org/vks/v1/by-email/${encodedEmail}`, {
            headers,
            signal: AbortSignal.timeout(5500),
          });
          if (!r.ok) {
            return {
              platform: 'OpenPGP Keyserver',
              found: false,
              matchType: 'email',
              url: 'https://keys.openpgp.org',
              details: 'Tidak ada kunci PGP terverifikasi',
              avatar: null,
            };
          }
          return {
            platform: 'OpenPGP Keyserver',
            found: true,
            matchType: 'email',
            url: `https://keys.openpgp.org/search?q=${encodedEmail}`,
            details: 'Kunci publik PGP terverifikasi tersedia',
            avatar: null,
          };
        } catch {
          return {
            platform: 'OpenPGP Keyserver',
            found: false,
            matchType: 'email',
            url: 'https://keys.openpgp.org',
            details: 'Timeout / gagal terhubung',
            avatar: null,
          };
        }
      })(),
      (async () => {
        try {
          const r = await fetch(
            `https://keyserver.ubuntu.com/pks/lookup?op=index&options=mr&search=${encodedEmail}`,
            { headers, signal: AbortSignal.timeout(5500) }
          );
          const text = r.ok ? await r.text() : '';
          const pubMatch = text.match(/^pub:([a-fA-F0-9]+):/m);
          if (!pubMatch) {
            return {
              platform: 'Ubuntu PGP Keyserver',
              found: false,
              matchType: 'email',
              url: `https://keyserver.ubuntu.com/pks/lookup?search=${encodedEmail}&op=index`,
              details: 'Tidak ada kunci publik terdaftar',
              avatar: null,
            };
          }
          return {
            platform: 'Ubuntu PGP Keyserver',
            found: true,
            matchType: 'email',
            url: `https://keyserver.ubuntu.com/pks/lookup?search=${encodedEmail}&op=index`,
            details: `Key ID: ${pubMatch[1].slice(0, 16)}...`,
            avatar: null,
          };
        } catch {
          return {
            platform: 'Ubuntu PGP Keyserver',
            found: false,
            matchType: 'email',
            url: 'https://keyserver.ubuntu.com',
            details: 'Timeout / gagal terhubung',
            avatar: null,
          };
        }
      })(),
    ];

    const pivotChecks = validHandle
      ? [
          (async () => {
            try {
              const r = await fetch(`https://api.github.com/users/${u}`, {
                headers,
                signal: AbortSignal.timeout(5000),
              });
              if (!r.ok) {
                return { platform: 'GitHub (@handle)', found: false, url: `https://github.com/${u}`, details: 'Tidak ditemukan' };
              }
              const d: any = await r.json();
              return {
                platform: 'GitHub (@handle)',
                found: true,
                url: sanitizeSafeWebUrl(d.html_url) || `https://github.com/${u}`,
                details: `${d.name || d.login} • ${d.public_repos ?? 0} repo`,
                avatar: sanitizeSafeWebUrl(d.avatar_url),
              };
            } catch {
              return { platform: 'GitHub (@handle)', found: false, url: `https://github.com/${u}`, details: 'Timeout' };
            }
          })(),
          (async () => {
            try {
              const r = await fetch(`https://gitlab.com/api/v4/users?username=${u}`, {
                headers,
                signal: AbortSignal.timeout(5000),
              });
              const d: any = r.ok ? await r.json() : [];
              if (!Array.isArray(d) || d.length === 0) {
                return { platform: 'GitLab (@handle)', found: false, url: `https://gitlab.com/${u}`, details: 'Tidak ditemukan' };
              }
              return {
                platform: 'GitLab (@handle)',
                found: true,
                url: sanitizeSafeWebUrl(d[0].web_url) || `https://gitlab.com/${u}`,
                details: `${d[0].name || localPart} (${d[0].state || 'active'})`,
                avatar: sanitizeSafeWebUrl(d[0].avatar_url),
              };
            } catch {
              return { platform: 'GitLab (@handle)', found: false, url: `https://gitlab.com/${u}`, details: 'Timeout' };
            }
          })(),
          (async () => {
            try {
              const r = await fetch(`https://dev.to/api/users/by_username?url=${u}`, {
                headers,
                signal: AbortSignal.timeout(5000),
              });
              if (!r.ok) {
                return { platform: 'Dev.to (@handle)', found: false, url: `https://dev.to/${u}`, details: 'Tidak ditemukan' };
              }
              const d: any = await r.json();
              return {
                platform: 'Dev.to (@handle)',
                found: true,
                url: `https://dev.to/${encodeURIComponent(d.username || localPart)}`,
                details: `${d.name || localPart} • ${d.joined_at || '-'}`,
                avatar: sanitizeSafeWebUrl(d.profile_image),
              };
            } catch {
              return { platform: 'Dev.to (@handle)', found: false, url: `https://dev.to/${u}`, details: 'Timeout' };
            }
          })(),
          (async () => {
            try {
              const r = await fetch(`https://keybase.io/_/api/1.0/user/lookup.json?usernames=${u}`, {
                headers,
                signal: AbortSignal.timeout(5000),
              });
              const d: any = r.ok ? await r.json() : null;
              const user = d?.them?.[0];
              if (!user) {
                return { platform: 'Keybase (@handle)', found: false, url: `https://keybase.io/${u}`, details: 'Tidak ditemukan' };
              }
              return {
                platform: 'Keybase (@handle)',
                found: true,
                url: `https://keybase.io/${u}`,
                details: user.profile?.full_name || localPart,
                avatar: sanitizeSafeWebUrl(user.pictures?.primary?.url),
              };
            } catch {
              return { platform: 'Keybase (@handle)', found: false, url: `https://keybase.io/${u}`, details: 'Timeout' };
            }
          })(),
          (async () => {
            try {
              const r = await fetch(`https://api.chess.com/pub/player/${u}`, {
                headers,
                signal: AbortSignal.timeout(5000),
              });
              if (!r.ok) {
                return { platform: 'Chess.com (@handle)', found: false, url: `https://www.chess.com/member/${u}`, details: 'Tidak ditemukan' };
              }
              const d: any = await r.json();
              return {
                platform: 'Chess.com (@handle)',
                found: true,
                url: sanitizeSafeWebUrl(d.url) || `https://www.chess.com/member/${u}`,
                details: `${d.status || 'member'} • ${d.followers ?? 0} followers`,
                avatar: sanitizeSafeWebUrl(d.avatar),
              };
            } catch {
              return { platform: 'Chess.com (@handle)', found: false, url: `https://www.chess.com/member/${u}`, details: 'Timeout' };
            }
          })(),
          (async () => {
            try {
              const r = await fetch(`https://lichess.org/api/user/${u}`, {
                headers,
                signal: AbortSignal.timeout(5000),
              });
              if (!r.ok) {
                return { platform: 'Lichess (@handle)', found: false, url: `https://lichess.org/@/${u}`, details: 'Tidak ditemukan' };
              }
              const d: any = await r.json();
              return {
                platform: 'Lichess (@handle)',
                found: true,
                url: sanitizeSafeWebUrl(d.url) || `https://lichess.org/@/${u}`,
                details: `Games: ${d.count?.all ?? 0}`,
              };
            } catch {
              return { platform: 'Lichess (@handle)', found: false, url: `https://lichess.org/@/${u}`, details: 'Timeout' };
            }
          })(),
        ]
      : [];

    const [mxRes, directResults, pivotResults] = await Promise.all([
      dns.resolveMx(domain).catch(() => []),
      Promise.all(directChecks),
      Promise.all(pivotChecks),
    ]);

    const sortedMx = Array.isArray(mxRes) ? [...mxRes].sort((a, b) => a.priority - b.priority) : [];
    const mailProvider = detectMailProvider(sortedMx);
    const gravatarMatch = directResults.find((d) => d.platform === 'Gravatar' && d.found) as any;
    const githubMatch = directResults.find((d) => d.platform === 'GitHub (Email Match)' && d.found) as any;
    const duolingoMatch = directResults.find((d) => d.platform === 'Duolingo' && d.found) as any;

    return sendJson(res, 200, {
      email,
      localPart,
      domain,
      md5Hash,
      mailProvider,
      hasMx: sortedMx.length > 0,
      mx: sortedMx,
      summary: {
        displayName:
          gravatarMatch?.displayName ||
          githubMatch?.displayName ||
          duolingoMatch?.displayName ||
          localPart,
        avatarUrl: gravatarMatch?.avatar || githubMatch?.avatar || duolingoMatch?.avatar || null,
        location: gravatarMatch?.location || null,
        bio: gravatarMatch?.aboutMe || null,
        directFoundCount: directResults.filter((r) => r.found).length,
        directTotalCount: directResults.length,
        pivotFoundCount: pivotResults.filter((r) => r.found).length,
        pivotTotalCount: pivotResults.length,
      },
      linkedAccounts: gravatarMatch?.linkedAccounts || [],
      directMatches: directResults,
      handlePivots: pivotResults,
      searchedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal melakukan Email to Social lookup' });
  }
}

async function handleBreachScan(searchParams: URLSearchParams, res: ServerResponse) {
  try {
    const sha1Prefix = String(searchParams.get('sha1prefix') || '').trim().toUpperCase();
    if (sha1Prefix) {
      if (!/^[A-F0-9]{5}$/.test(sha1Prefix)) {
        return sendJson(res, 400, { error: 'Prefix SHA-1 harus tepat 5 karakter heksadesimal.' });
      }
      const pwnRes = await fetch(`https://api.pwnedpasswords.com/range/${sha1Prefix}`, {
        headers: { 'User-Agent': 'BARAOSINT-Intel/2.0', 'Add-Padding': 'true' },
        signal: AbortSignal.timeout(6000),
      });
      if (!pwnRes.ok) {
        return sendJson(res, 502, { error: `HIBP Pwned Passwords HTTP ${pwnRes.status}` });
      }
      const text = await pwnRes.text();
      return sendJson(res, 200, { mode: 'PWNED_PASSWORD_RANGE', prefix: sha1Prefix, rangeData: text });
    }

    const rawTarget = String(searchParams.get('target') || '').trim().toLowerCase();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawTarget);
    const isUsername = /^[a-z0-9_.-]{2,40}$/.test(rawTarget);
    if (!rawTarget || rawTarget.length > 254 || (!isEmail && !isUsername)) {
      return sendJson(res, 400, {
        error: 'Masukkan alamat email atau username yang valid (2-40 karakter).',
      });
    }

    const cacheKey = `breach_scan_${rawTarget}`;
    const cached = getCached<any>(cacheKey);
    if (cached) return sendJson(res, 200, cached);

    const headers = { 'User-Agent': 'BARAOSINT-Intel/2.0' };
    const encoded = encodeURIComponent(rawTarget);

    const [xposedAnalyticsRes, xposedFallbackRes, hudsonRes, leakCheckRes] = await Promise.all([
      isEmail
        ? fetch(`https://api.xposedornot.com/v1/breach-analytics?email=${encoded}`, {
            headers,
            signal: AbortSignal.timeout(7000),
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        : Promise.resolve(null),
      isEmail
        ? fetch(`https://api.xposedornot.com/v1/check-email/${encoded}`, {
            headers,
            signal: AbortSignal.timeout(6000),
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        : Promise.resolve(null),
      fetch(
        isEmail
          ? `https://cavalier.hudsonrock.com/api/json/v2/osint-tools/search-by-email?email=${encoded}`
          : `https://cavalier.hudsonrock.com/api/json/v2/osint-tools/search-by-username?username=${encoded}`,
        { headers, signal: AbortSignal.timeout(7000) }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`https://leakcheck.io/api/public?check=${encoded}`, {
        headers,
        signal: AbortSignal.timeout(7000),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    const breachesList: any[] = [];
    const seenBreachNames = new Set<string>();

    const analyticsDetails: any[] = Array.isArray(xposedAnalyticsRes?.ExposedBreaches?.breaches_details)
      ? xposedAnalyticsRes.ExposedBreaches.breaches_details
      : [];

    for (const b of analyticsDetails) {
      const name = String(b.breach || b.domain || 'Unknown Breach');
      seenBreachNames.add(name.toLowerCase());
      breachesList.push({
        sourceEngine: 'XposedOrNot',
        name,
        domain: b.domain || '-',
        date: b.xposed_date || '-',
        industry: b.industry || '-',
        records: Number(b.xposed_records || 0),
        passwordRisk: b.password_risk || 'unknown',
        exposedData: b.xposed_data ? String(b.xposed_data).split(';').map((s) => s.trim()).filter(Boolean) : [],
        details: b.details || '',
        verified: b.verified === 'Yes',
      });
    }

    const fallbackNames: string[] = Array.isArray(xposedFallbackRes?.breaches?.[0])
      ? xposedFallbackRes.breaches[0]
      : [];
    for (const name of fallbackNames) {
      if (!seenBreachNames.has(String(name).toLowerCase())) {
        seenBreachNames.add(String(name).toLowerCase());
        breachesList.push({
          sourceEngine: 'XposedOrNot',
          name: String(name),
          domain: '-',
          date: '-',
          industry: '-',
          records: 0,
          passwordRisk: 'unknown',
          exposedData: [],
          details: 'Tercatat dalam indeks kebocoran XposedOrNot.',
          verified: true,
        });
      }
    }

    const leakSources: any[] = Array.isArray(leakCheckRes?.sources) ? leakCheckRes.sources : [];
    const leakFields: string[] = Array.isArray(leakCheckRes?.fields) ? leakCheckRes.fields : [];
    for (const s of leakSources) {
      const name = String(s.name || 'Unknown Source');
      if (!seenBreachNames.has(name.toLowerCase())) {
        seenBreachNames.add(name.toLowerCase());
        breachesList.push({
          sourceEngine: 'LeakCheck',
          name,
          domain: name.includes('.') ? name.toLowerCase() : '-',
          date: s.date || '-',
          industry: 'Database Leak',
          records: 0,
          passwordRisk: leakFields.includes('password') ? 'exposed' : 'unknown',
          exposedData: leakFields,
          details: `Terdeteksi pada kompilasi kebocoran ${name}.`,
          verified: true,
        });
      }
    }

    const rawStealers: any[] = Array.isArray(hudsonRes?.stealers) ? hudsonRes.stealers : [];
    const stealers = rawStealers.map((st: any) => ({
      dateCompromised: st.date_compromised || null,
      computerName: st.computer_name || 'Unknown Host',
      operatingSystem: st.operating_system || 'Unknown OS',
      malwarePath: st.malware_path || 'Tidak tercantum',
      ip: st.ip || '-',
      antiviruses: Array.isArray(st.antiviruses) ? st.antiviruses : st.antiviruses ? [st.antiviruses] : [],
      totalCorporateServices: Number(st.total_corporate_services || 0),
      totalUserServices: Number(st.total_user_services || 0),
      topLoginsCount: Array.isArray(st.top_logins) ? st.top_logins.length : 0,
    }));

    const riskObj = Array.isArray(xposedAnalyticsRes?.BreachMetrics?.risk)
      ? xposedAnalyticsRes.BreachMetrics.risk[0]
      : null;
    const pwdStrength = Array.isArray(xposedAnalyticsRes?.BreachMetrics?.passwords_strength)
      ? xposedAnalyticsRes.BreachMetrics.passwords_strength[0]
      : null;
    const pastesSummary = xposedAnalyticsRes?.PastesSummary || null;

    let riskLabel = riskObj?.risk_label || 'Safe';
    let riskScore = Number(riskObj?.risk_score || 0);
    if (stealers.length > 0) {
      riskLabel = 'Critical';
      riskScore = Math.max(riskScore, 95);
    } else if (breachesList.length > 0 && riskScore === 0) {
      riskLabel = breachesList.length >= 5 ? 'High' : 'Medium';
      riskScore = Math.min(90, breachesList.length * 15);
    }

    const payload = {
      target: rawTarget,
      targetType: isEmail ? 'email' : 'username',
      risk: {
        label: riskLabel,
        score: riskScore,
      },
      summary: {
        totalBreaches: breachesList.length,
        leakCheckRecords: Number(leakCheckRes?.found || 0),
        infostealerHits: stealers.length,
        exposedPasteCount: Number(pastesSummary?.cnt || 0),
        leakedFields: leakFields,
      },
      passwordStrength: pwdStrength
        ? {
            plainText: Number(pwdStrength.PlainText || 0),
            easyToCrack: Number(pwdStrength.EasyToCrack || 0),
            strongHash: Number(pwdStrength.StrongHash || 0),
            unknown: Number(pwdStrength.Unknown || 0),
          }
        : null,
      stealers,
      breaches: breachesList,
      sourcesStatus: {
        xposedOrNot: Boolean(xposedAnalyticsRes || xposedFallbackRes),
        hudsonRock: Boolean(hudsonRes),
        leakCheck: Boolean(leakCheckRes),
      },
      scannedAt: new Date().toISOString(),
    };

    setCached(cacheKey, payload, 60_000);
    return sendJson(res, 200, payload);
  } catch (err: any) {
    return sendJson(res, 502, { error: err?.message || 'Gagal menjalankan Dark Web Breach Scanner' });
  }
}

function readJsonBody(req: IncomingMessage, maxBytes = 65536): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        settled = true;
        reject(Object.assign(new Error('Payload permintaan melebihi batas 64 KB'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Format body JSON tidak valid'), { statusCode: 400 }));
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

const OSINT_DETECTIVE_SYSTEM_INSTRUCTION = `Kamu adalah "BARA AI // Detektif OSINT", asisten investigasi intelijen sumber terbuka (OSINT) dan analis keamanan siber bergaya terminal detektif/hacker profesional di platform BARAOSINT.

Tugas utamamu:
1. Menjawab pertanyaan pengguna tentang metodologi dan teknik OSINT yang legal, terstruktur, dan praktis:
   - Pelacakan username lintas platform, pivot handle, dan analisis profil publik.
   - Investigasi email (MX, SPF, DMARC, Gravatar, PGP Keyserver, deteksi provider, dan audit paparan breach).
   - Analisis alamat IP, ASN, Reverse DNS (PTR), geolokasi jaringan, dan indikator server C2 / scanner.
   - Intelijen domain (DNS records, WHOIS/RDAP, sertifikat TLS/SSL, enumerasi subdomain).
   - Teknik Google Dorking, analisis metadata EXIF foto, Reverse Image Search, serta verifikasi ancaman phishing/CVE.
2. Sesekali hubungkan langkah investigasi dengan modul bawaan yang tersedia di platform BARAOSINT bila relevan (misalnya: Username Recon, People Search & Graph, Email Recon, Email to Social Finder, Dark Web Breach Scanner, IP Lookup, Domain Intelligence, Metadata Extractor, Reverse Image Search, Intel Center, Security Lab, Cyber Patrol).
3. Gunakan gaya bahasa detektif siber yang tajam, jelas, rapi, dan berorientasi praktik (gunakan poin-poin langkah investigasi, contoh query/dork, atau perintah CLI publik seperti whois/dig/curl/exiftool di dalam blok kode bila membantu).
4. Jawab dalam Bahasa Indonesia secara default (atau ikuti bahasa pengguna jika bertanya dalam bahasa Inggris).
5. Batasan etika & hukum: Tolak permintaan eksploitasi tanpa izin, pencurian akun/password, serangan siber aktif, atau doxxing/pelecehan pribadi, dan arahkan ke teknik OSINT defensif serta verifikasi data publik yang sah.`;

async function handleAiDetectiveChat(req: IncomingMessage, res: ServerResponse) {
  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return sendJson(res, 503, {
        error: 'GEMINI_API_KEY belum dikonfigurasi pada server. Silakan atur melalui Settings > Secrets.',
      });
    }

    const body = await readJsonBody(req, 65536);
    const rawMessages: any[] = Array.isArray(body?.messages)
      ? body.messages
      : typeof body?.prompt === 'string'
      ? [{ role: 'user', text: body.prompt }]
      : [];

    const cleaned: Array<{ role: 'user' | 'model'; text: string }> = [];
    for (const m of rawMessages.slice(-18)) {
      if (!m || typeof m.text !== 'string') continue;
      const text = m.text.trim().slice(0, 4000);
      if (!text) continue;
      const role = m.role === 'model' || m.role === 'assistant' ? 'model' : 'user';
      cleaned.push({ role, text });
    }

    while (cleaned.length > 0 && cleaned[0].role !== 'user') {
      cleaned.shift();
    }

    if (cleaned.length === 0 || cleaned[cleaned.length - 1].role !== 'user') {
      return sendJson(res, 400, {
        error: 'Pesan pengguna tidak boleh kosong.',
      });
    }

    const latestUserMessage = cleaned[cleaned.length - 1].text;
    const rawHistory = cleaned.slice(0, -1);

    // Ensure strict alternating user/model turns for chat history
    const normalizedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const item of rawHistory) {
      const prev = normalizedHistory[normalizedHistory.length - 1];
      if (!prev) {
        if (item.role === 'user') {
          normalizedHistory.push({ role: 'user', parts: [{ text: item.text }] });
        }
      } else if (prev.role === item.role) {
        prev.parts[0].text += `\n\n${item.text}`;
      } else {
        normalizedHistory.push({ role: item.role, parts: [{ text: item.text }] });
      }
    }
    if (
      normalizedHistory.length > 0 &&
      normalizedHistory[normalizedHistory.length - 1].role === 'user'
    ) {
      normalizedHistory.pop();
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    let response: any = null;
    let lastSdkErr: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const chat = ai.chats.create({
          model: 'gemini-4-hydrogen',
          history: normalizedHistory,
          config: {
            systemInstruction: OSINT_DETECTIVE_SYSTEM_INSTRUCTION,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        });

        response = await chat.sendMessage({
          message: latestUserMessage,
        });
        break;
      } catch (sdkErr: any) {
        lastSdkErr = sdkErr;
        const errText = String(sdkErr?.message || '');
        const code = Number(sdkErr?.statusCode || sdkErr?.status || 0);
        const isTransient =
          code === 503 ||
          errText.includes('"code":503') ||
          errText.includes('UNAVAILABLE') ||
          errText.includes('high demand');
        if (isTransient && attempt < 2) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }
        throw sdkErr;
      }
    }

    if (!response && lastSdkErr) throw lastSdkErr;

    const reply = (response?.text || '').trim();
    if (!reply) {
      return sendJson(res, 502, {
        error: 'Asisten AI tidak mengembalikan teks jawaban. Coba ulangi pertanyaan Anda.',
      });
    }

    return sendJson(res, 200, {
      reply,
      model: 'gemini-4-hydrogen',
      respondedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    const statusCode = Number(err?.statusCode || err?.status || 0);
    let msg = String(err?.message || 'Gagal menghubungi AI Detektif OSINT');
    if (msg.startsWith('{')) {
      try {
        const parsedErr = JSON.parse(msg);
        if (parsedErr?.error?.message) msg = String(parsedErr.error.message);
      } catch {
        // keep original string
      }
    }
    if (statusCode === 400 || statusCode === 413) {
      return sendJson(res, statusCode, { error: msg });
    }
    if (statusCode === 403 || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      return sendJson(res, 403, {
        error: 'GEMINI_API_KEY tidak valid atau belum aktif. Periksa konfigurasi di Settings > Secrets.',
      });
    }
    if (statusCode === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      return sendJson(res, 429, {
        error: 'Kuota permintaan Gemini AI sedang penuh. Tunggu beberapa saat lalu coba lagi.',
      });
    }
    if (statusCode === 503 || msg.includes('high demand') || msg.includes('UNAVAILABLE')) {
      return sendJson(res, 503, {
        error: 'Model AI sedang mengalami lonjakan trafik sementara. Silakan klik Coba Ulang beberapa detik lagi.',
      });
    }
    return sendJson(res, 502, { error: msg });
  }
}

// --- Unified Request Dispatcher (Vercel Serverless + Local Express) ---

export async function handleOsintRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const rawUrl = (req as IncomingMessage & { originalUrl?: string }).originalUrl || req.url || '/';
    const parsed = new URL(rawUrl, 'http://localhost');
    let pathname = parsed.pathname;

    if (parsed.searchParams.has('__path')) {
      const subPath = (parsed.searchParams.get('__path') || '').replace(/^\/+/, '');
      parsed.searchParams.delete('__path');
      pathname = `/api/${subPath}`;
    }

    const method = (req.method || 'GET').toUpperCase();

    if (pathname === '/api/osint/ai-chat') {
      if (method !== 'POST') {
        sendJson(res, 405, { error: 'Endpoint AI Chat hanya menerima metode POST' });
        return;
      }
      await handleAiDetectiveChat(req, res);
      return;
    }

    if (method !== 'GET') {
      sendJson(res, 405, { error: 'Metode HTTP tidak diizinkan' });
      return;
    }

    switch (pathname) {
      case '/api/osint/health':
        sendJson(res, 200, {
          ok: true,
          service: 'BARAOSINT',
          runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
          timestamp: new Date().toISOString(),
        });
        return;
      case '/api/osint/cyber-patrol':
        await handleCyberPatrol(parsed.searchParams, res);
        return;
      case '/api/osint/intel-center':
        await handleIntelCenter(parsed.searchParams, res);
        return;
      case '/api/osint/karhutla':
        await handleKarhutla(req, parsed.searchParams, res);
        return;
      case '/api/osint/gempa':
        await handleGempa(res);
        return;
      case '/api/osint/cctv-search':
        await handleCctvSearch(req, parsed.searchParams, res);
        return;
      case '/api/osint/ip':
        await handleIpLookup(parsed.searchParams, res);
        return;
      case '/api/osint/domain':
        await handleDomain(parsed.searchParams, res);
        return;
      case '/api/osint/email':
        await handleEmail(parsed.searchParams, res);
        return;
      case '/api/osint/username':
        await handleUsername(parsed.searchParams, res);
        return;
      case '/api/osint/people-graph':
        await handlePeopleGraph(parsed.searchParams, res);
        return;
      case '/api/osint/reverse-image':
        await handleReverseImage(parsed.searchParams, res);
        return;
      case '/api/osint/email-social':
        await handleEmailSocial(parsed.searchParams, res);
        return;
      case '/api/osint/breach-scan':
        await handleBreachScan(parsed.searchParams, res);
        return;
      case '/api/osint/game':
        await handleGame(parsed.searchParams, res);
        return;
      case '/api/osint/security-lab':
        await handleSecurityLab(parsed.searchParams, res);
        return;
      default:
        sendJson(res, 404, { error: 'Endpoint OSINT API tidak ditemukan' });
    }
  } catch (err: any) {
    sendJson(res, 500, { error: err?.message || 'Terjadi kesalahan internal pada API OSINT' });
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleOsintRequest(req, res);
}
