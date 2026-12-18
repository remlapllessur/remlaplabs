import type {
  GeoLocation,
  RadioNowPlaying,
  RadioResolveResult,
  RadioSearchResponse,
  RadioStation,
} from "../types";

const RADIO_BROWSER_HOSTS = [
  "https://de1.api.radio-browser.info",
  "https://at1.api.radio-browser.info",
  "https://nl1.api.radio-browser.info",
  "https://fi1.api.radio-browser.info",
];

const USER_AGENT = "RemlapLabsRadio/2.0 (+https://remlaplabs.com)";

interface RawRadioBrowserStation {
  stationuuid?: string;
  name?: string;
  url?: string;
  url_resolved?: string;
  homepage?: string;
  favicon?: string;
  tags?: string;
  country?: string;
  countrycode?: string;
  state?: string;
  language?: string;
  votes?: number;
  codec?: string;
  bitrate?: number;
  hls?: number;
  lastcheckok?: number;
  clickcount?: number;
  geo_lat?: number | null;
  geo_long?: number | null;
}

/* ---------- Geo & String Helpers ---------- */

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusMiles = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMiles * c;
}

function cleanText(value: unknown, maxLen = 140): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function sanitizeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/* ---------- SSRF Protection for External Stream URLs ---------- */

function isPrivateOrReservedIpv4(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const [a, b, c, d] = match.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n < 0 || n > 255)) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!lower) return true;
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower.endsWith(".home.arpa")
  ) {
    return true;
  }
  // Block bare integer or hex IP obfuscations like 2130706433 or 0x7f000001
  if (/^(0x[0-9a-f]+|\d+)$/i.test(lower)) return true;
  if (isPrivateOrReservedIpv4(lower)) return true;
  // Block IPv6 loopback, link-local, unique-local, mapped IPv4
  if (lower.includes(":")) {
    if (
      lower === "::" ||
      lower === "::1" ||
      lower.startsWith("fe80:") ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("::ffff:")
    ) {
      return true;
    }
  }
  return false;
}

export function validateExternalStreamUrl(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (isBlockedHost(parsed.hostname)) return null;
  return parsed;
}

/* ---------- Radio Browser Normalization & Fetch ---------- */

export function normalizeStation(
  raw: RawRadioBrowserStation,
  referenceLocation?: { latitude: number; longitude: number } | null
): RadioStation | null {
  const streamUrl = sanitizeHttpUrl(raw.url_resolved) ?? sanitizeHttpUrl(raw.url);
  if (!streamUrl) return null;

  const name = cleanText(raw.name, 120);
  if (!name) return null;

  const id = cleanText(raw.stationuuid, 64) || streamUrl;
  const tags = cleanText(raw.tags, 300)
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0 && t.length <= 32)
    .slice(0, 6);

  const lat =
    typeof raw.geo_lat === "number" && Number.isFinite(raw.geo_lat) ? raw.geo_lat : null;
  const lon =
    typeof raw.geo_long === "number" && Number.isFinite(raw.geo_long) ? raw.geo_long : null;

  let distanceMiles: number | null = null;
  if (
    referenceLocation &&
    lat !== null &&
    lon !== null &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    !(lat === 0 && lon === 0)
  ) {
    distanceMiles = Math.round(
      haversineMiles(referenceLocation.latitude, referenceLocation.longitude, lat, lon)
    );
  }

  const isHls =
    raw.hls === 1 || /\.m3u8(\?|$)/i.test(streamUrl) || /\/hls\//i.test(streamUrl);
  const faviconRaw = sanitizeHttpUrl(raw.favicon);

  return {
    id,
    name,
    streamUrl,
    homepage: sanitizeHttpUrl(raw.homepage),
    favicon: faviconRaw && faviconRaw.startsWith("https://") ? faviconRaw : null,
    country: cleanText(raw.country, 64),
    countryCode: cleanText(raw.countrycode, 8).toUpperCase(),
    state: cleanText(raw.state, 64),
    language: cleanText(raw.language, 64),
    tags,
    codec: cleanText(raw.codec, 16).toUpperCase() || (isHls ? "HLS" : "MP3"),
    bitrate: typeof raw.bitrate === "number" && Number.isFinite(raw.bitrate) ? Math.max(0, Math.round(raw.bitrate)) : 0,
    hls: isHls,
    isHttps: streamUrl.startsWith("https://"),
    votes: typeof raw.votes === "number" && Number.isFinite(raw.votes) ? raw.votes : 0,
    clickCount:
      typeof raw.clickcount === "number" && Number.isFinite(raw.clickcount)
        ? raw.clickcount
        : 0,
    latitude: lat,
    longitude: lon,
    distanceMiles,
  };
}

function deduplicateStations(stations: RadioStation[]): RadioStation[] {
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const out: RadioStation[] = [];

  for (const st of stations) {
    const urlKey = st.streamUrl.toLowerCase().replace(/\/+$/, "");
    if (seenIds.has(st.id) || seenUrls.has(urlKey)) continue;
    seenIds.add(st.id);
    seenUrls.add(urlKey);
    out.push(st);
  }
  return out;
}

async function fetchRadioBrowserJson(
  pathWithQuery: string,
  fetchFn: typeof fetch = fetch
): Promise<RawRadioBrowserStation[]> {
  let lastError: Error | null = null;

  for (const host of RADIO_BROWSER_HOSTS) {
    try {
      const res = await fetchFn(`${host}${pathWithQuery}`, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        lastError = new Error(`Radio Browser ${host} returned HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as unknown;
      if (Array.isArray(data)) {
        return data as RawRadioBrowserStation[];
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError ?? new Error("Unable to reach Radio Browser directory");
}

/* ---------- Public Directory Operations ---------- */

export async function fetchLocalRadioStations(
  location: GeoLocation,
  ctx: ExecutionContext,
  limit = 36,
  fetchFn: typeof fetch = fetch
): Promise<RadioSearchResponse> {
  const safeLimit = Math.max(8, Math.min(60, limit));
  const locationLabel = [location.city, location.regionCode || location.region || location.country]
    .filter(Boolean)
    .join(", ");

  const cacheKeyUrl = `https://cache.remlaplabs.internal/radio/local/v1/${encodeURIComponent(
    `${location.country}:${location.region}:${location.city}:${location.latitude.toFixed(2)}:${location.longitude.toFixed(2)}:${safeLimit}`
  )}`;
  const cacheKey = new Request(cacheKeyUrl);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    return (await cached.json()) as RadioSearchResponse;
  }

  const queries: string[] = [];
  const cc = location.country.trim().toUpperCase();
  const state = location.region.trim();
  const city = location.city.trim();

  if (cc && state) {
    const p = new URLSearchParams({
      countrycode: cc,
      state,
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "60",
    });
    queries.push(`/json/stations/search?${p.toString()}`);
  }

  if (city && city.length >= 2) {
    const p = new URLSearchParams({
      name: city,
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "24",
    });
    if (cc) p.set("countrycode", cc);
    queries.push(`/json/stations/search?${p.toString()}`);
  }

  // Always include country top fallback when state is empty or non-US small regions
  if (cc && (!state || queries.length < 2)) {
    const p = new URLSearchParams({
      countrycode: cc,
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "40",
    });
    queries.push(`/json/stations/search?${p.toString()}`);
  }

  if (queries.length === 0) {
    queries.push("/json/stations/topclick/40?hidebroken=true");
  }

  const settled = await Promise.allSettled(
    queries.map((q) => fetchRadioBrowserJson(q, fetchFn))
  );

  let rawAll: RawRadioBrowserStation[] = [];
  for (const res of settled) {
    if (res.status === "fulfilled") {
      rawAll.push(...res.value);
    }
  }

  // If state + city yielded very few results, fall back to country top stations
  if (rawAll.length < 12 && cc) {
    try {
      const fallbackParams = new URLSearchParams({
        countrycode: cc,
        hidebroken: "true",
        order: "clickcount",
        reverse: "true",
        limit: "45",
      });
      const fallbackRows = await fetchRadioBrowserJson(
        `/json/stations/search?${fallbackParams.toString()}`,
        fetchFn
      );
      rawAll.push(...fallbackRows);
    } catch {
      // Keep whatever we already gathered
    }
  }

  const cityLower = city.toLowerCase();
  const stateLower = state.toLowerCase();
  const refLoc = { latitude: location.latitude, longitude: location.longitude };

  const normalized = deduplicateStations(
    rawAll
      .filter((r) => r.lastcheckok !== 0)
      .map((r) => normalizeStation(r, refLoc))
      .filter((st): st is RadioStation => st !== null)
  );

  // Rank stations: very close geo distance & city match first, then state match + popularity + HTTPS bonus
  normalized.sort((a, b) => {
    const score = (st: RadioStation): number => {
      let s = Math.log10(Math.max(10, st.clickCount + st.votes * 2)) * 18;
      if (st.isHttps) s += 10;
      if (st.bitrate >= 96) s += 5;
      if (st.favicon) s += 3;

      const haystack = `${st.name} ${st.state} ${st.tags.join(" ")}`.toLowerCase();
      if (cityLower && haystack.includes(cityLower)) s += 45;
      if (stateLower && st.state.toLowerCase().includes(stateLower)) s += 20;

      if (st.distanceMiles !== null) {
        if (st.distanceMiles <= 30) s += 70;
        else if (st.distanceMiles <= 75) s += 45;
        else if (st.distanceMiles <= 160) s += 20;
        else if (st.distanceMiles > 500) s -= 25;
      }
      return s;
    };
    return score(b) - score(a);
  });

  const payload: RadioSearchResponse = {
    stations: normalized.slice(0, safeLimit),
    query: locationLabel,
    mode: "local",
    locationLabel,
    fetchedAt: new Date().toISOString(),
  };

  ctx.waitUntil(
    cache.put(
      cacheKey,
      new Response(JSON.stringify(payload), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=600",
        },
      })
    )
  );

  return payload;
}

export interface RadioSearchParams {
  query?: string;
  tag?: string;
  country?: string;
  language?: string;
  mode?: "search" | "top" | "trending" | "tag";
  order?: "clickcount" | "votes" | "bitrate" | "clicktrend";
  limit?: number;
  offset?: number;
}

export async function searchRadioStations(
  params: RadioSearchParams,
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<RadioSearchResponse> {
  const query = cleanText(params.query ?? "", 80);
  const tag = cleanText(params.tag ?? "", 40).toLowerCase();
  const country = cleanText(params.country ?? "", 8).toUpperCase();
  const language = cleanText(params.language ?? "", 32).toLowerCase();
  const order = params.order ?? (params.mode === "trending" ? "clicktrend" : "clickcount");
  const limit = Math.max(1, Math.min(60, params.limit ?? 36));
  const offset = Math.max(0, Math.min(500, params.offset ?? 0));
  const mode =
    params.mode ??
    (tag && !query ? "tag" : query ? "search" : order === "clicktrend" ? "trending" : "top");

  const searchParams = new URLSearchParams({
    hidebroken: "true",
    order,
    reverse: "true",
    limit: String(limit),
    offset: String(offset),
  });

  if (query) searchParams.set("name", query);
  if (tag) searchParams.set("tag", tag);
  if (country && country.length === 2) searchParams.set("countrycode", country);
  if (language) searchParams.set("language", language);

  const cacheKey = new Request(
    `https://cache.remlaplabs.internal/radio/search/v1?${searchParams.toString()}`
  );
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) {
    return (await cached.json()) as RadioSearchResponse;
  }

  let rawRows = await fetchRadioBrowserJson(
    `/json/stations/search?${searchParams.toString()}`,
    fetchFn
  );

  // If searching by `name` returned sparse results and no explicit tag was set, also try matching tag/state
  if (query && !tag && rawRows.length < 10 && offset === 0) {
    try {
      const tagParams = new URLSearchParams({
        tag: query.toLowerCase(),
        hidebroken: "true",
        order,
        reverse: "true",
        limit: String(Math.min(24, limit)),
      });
      if (country && country.length === 2) tagParams.set("countrycode", country);
      const tagRows = await fetchRadioBrowserJson(
        `/json/stations/search?${tagParams.toString()}`,
        fetchFn
      );
      rawRows = [...rawRows, ...tagRows];
    } catch {
      // Non-critical fallback
    }
  }

  const stations = deduplicateStations(
    rawRows
      .filter((r) => r.lastcheckok !== 0)
      .map((r) => normalizeStation(r))
      .filter((st): st is RadioStation => st !== null)
  ).slice(0, limit);

  const payload: RadioSearchResponse = {
    stations,
    query: query || tag || country || mode,
    mode,
    fetchedAt: new Date().toISOString(),
  };

  ctx.waitUntil(
    cache.put(
      cacheKey,
      new Response(JSON.stringify(payload), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      })
    )
  );

  return payload;
}

/* ---------- Playlist Parsing (.pls / .m3u) ---------- */

export function extractStreamUrlFromPlaylist(body: string, contentType: string): string | null {
  const lowerCt = contentType.toLowerCase();
  const trimmed = body.trim();
  if (!trimmed) return null;

  // Do NOT unwrap HLS master/media playlists — those should be played by HLS.js / Safari
  if (
    lowerCt.includes("mpegurl") &&
    (/#EXT-X-VERSION/i.test(trimmed) ||
      /#EXT-X-STREAM-INF/i.test(trimmed) ||
      /#EXT-X-TARGETDURATION/i.test(trimmed))
  ) {
    return null;
  }

  // .pls format: File1=http://...
  if (lowerCt.includes("scpls") || /^\[playlist\]/im.test(trimmed)) {
    const match = trimmed.match(/^\s*File\d+\s*=\s*(https?:\/\/[^\s\r\n]+)/im);
    if (match?.[1]) return match[1].trim();
  }

  // Simple .m3u format: first non-comment http(s) URL
  const lines = trimmed.split(/\r?\n/);
  for (const line of lines) {
    const clean = line.trim();
    if (!clean || clean.startsWith("#")) continue;
    if (/^https?:\/\//i.test(clean)) {
      return clean;
    }
  }
  return null;
}

/* ---------- ICY "Now Playing" Metadata Extraction ---------- */

export function parseIcyStreamTitle(rawMeta: string): {
  streamTitle: string | null;
  artist: string | null;
  track: string | null;
} {
  const match = rawMeta.match(/StreamTitle='([^']*)'/i);
  const title = match?.[1]?.replace(/\0/g, "").replace(/\s+/g, " ").trim() ?? "";
  if (!title || title === "-" || title === " - ") {
    return { streamTitle: null, artist: null, track: null };
  }

  const sepIdx = title.indexOf(" - ");
  if (sepIdx > 0 && sepIdx < title.length - 3) {
    const artist = title.slice(0, sepIdx).trim();
    const track = title.slice(sepIdx + 3).trim();
    return {
      streamTitle: title,
      artist: artist || null,
      track: track || null,
    };
  }

  return { streamTitle: title, artist: null, track: title };
}

async function readExactBytes(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  targetBytes: number
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (total < targetBytes) {
    const { value, done } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }

  const merged = new Uint8Array(Math.min(total, targetBytes));
  let offset = 0;
  for (const chunk of chunks) {
    const remaining = merged.byteLength - offset;
    if (remaining <= 0) break;
    const slice = chunk.byteLength > remaining ? chunk.subarray(0, remaining) : chunk;
    merged.set(slice, offset);
    offset += slice.byteLength;
  }
  return merged;
}

export function normalizeAudioContentType(contentType: string | null): string {
  const raw = (contentType ?? "audio/mpeg").split(";")[0].trim().toLowerCase();
  if (!raw || raw === "application/octet-stream") return "audio/mpeg";
  if (raw === "audio/aacp" || raw === "application/aacp" || raw === "audio/x-aac") {
    return "audio/aac";
  }
  if (raw === "audio/x-mpeg" || raw === "audio/mp3" || raw === "audio/x-mp3") {
    return "audio/mpeg";
  }
  return raw;
}

export function buildHttpsUpgradeCandidate(url: URL): URL | null {
  if (url.protocol !== "http:") return null;
  // Only auto-upgrade standard HTTP port URLs; custom Icecast ports like :8000 rarely speak TLS on the same port
  if (url.port && url.port !== "80") return null;
  const upgraded = new URL(url.toString());
  upgraded.protocol = "https:";
  upgraded.port = "";
  return upgraded;
}

async function fetchStreamCandidate(
  targetUrl: URL,
  headers: Record<string, string>,
  timeoutMs: number | null,
  fetchFn: typeof fetch
): Promise<Response> {
  const upgraded = buildHttpsUpgradeCandidate(targetUrl);
  if (upgraded) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs ?? 4500);
    try {
      const httpsRes = await fetchFn(upgraded.toString(), {
        method: "GET",
        headers,
        redirect: "follow",
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (httpsRes.ok && httpsRes.body) {
        if (!httpsRes.url || validateExternalStreamUrl(httpsRes.url)) {
          return httpsRes;
        }
      }
      await httpsRes.body?.cancel();
    } catch {
      clearTimeout(timer);
      // Broadcaster doesn't support HTTPS — fall back to original HTTP URL
    }
  }

  return fetchFn(targetUrl.toString(), {
    method: "GET",
    headers,
    redirect: "follow",
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
  });
}

export async function fetchIcyNowPlaying(
  targetUrl: URL,
  fetchFn: typeof fetch = fetch
): Promise<RadioNowPlaying> {
  const base: RadioNowPlaying = {
    supported: false,
    streamTitle: null,
    artist: null,
    track: null,
    stationName: null,
    genre: null,
    bitrate: null,
    contentType: null,
    fetchedAt: new Date().toISOString(),
  };

  let res: Response;
  try {
    res = await fetchStreamCandidate(
      targetUrl,
      {
        "Icy-MetaData": "1",
        "User-Agent": USER_AGENT,
        Accept: "*/*",
      },
      4500,
      fetchFn
    );
  } catch {
    return base;
  }

  // Validate redirected final URL against SSRF rules
  if (res.url && !validateExternalStreamUrl(res.url)) {
    await res.body?.cancel();
    return base;
  }

  const contentType = res.headers.get("content-type");
  const stationName = cleanText(res.headers.get("icy-name"), 120) || null;
  const genre = cleanText(res.headers.get("icy-genre"), 80) || null;
  const brRaw = Number(res.headers.get("icy-br"));
  const bitrate = Number.isFinite(brRaw) && brRaw > 0 ? Math.round(brRaw) : null;
  const metaintRaw = Number(res.headers.get("icy-metaint"));

  const metaResult: RadioNowPlaying = {
    ...base,
    stationName,
    genre,
    bitrate,
    contentType,
  };

  if (!res.ok || !res.body) {
    await res.body?.cancel();
    return metaResult;
  }

  // Cap metaint at 64 KB so a misbehaving server cannot cause excessive bandwidth/memory reads
  if (!Number.isFinite(metaintRaw) || metaintRaw <= 0 || metaintRaw > 65536) {
    await res.body.cancel();
    return metaResult;
  }

  const reader = res.body.getReader();
  try {
    // Read `metaint` audio bytes + 1 length byte + up to 4080 bytes (255 * 16) of ICY metadata
    const maxNeeded = metaintRaw + 1 + 4080;
    const buf = await readExactBytes(reader, maxNeeded);
    if (buf.byteLength > metaintRaw) {
      const metaLen = buf[metaintRaw] * 16;
      metaResult.supported = true;
      if (metaLen > 0 && buf.byteLength >= metaintRaw + 1 + metaLen) {
        const metaBytes = buf.subarray(metaintRaw + 1, metaintRaw + 1 + metaLen);
        const rawMeta = new TextDecoder("utf-8", { fatal: false }).decode(metaBytes);
        const parsed = parseIcyStreamTitle(rawMeta);
        metaResult.streamTitle = parsed.streamTitle;
        metaResult.artist = parsed.artist;
        metaResult.track = parsed.track;
      }
    }
  } catch {
    // Stream closed early or timed out — return headers we already have
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  return metaResult;
}

/* ---------- Custom URL Resolver & HTTP Stream Relay ---------- */

export async function resolveCustomStream(
  targetUrl: URL,
  fetchFn: typeof fetch = fetch
): Promise<RadioResolveResult> {
  const res = await fetchStreamCandidate(
    targetUrl,
    {
      "Icy-MetaData": "1",
      "User-Agent": USER_AGENT,
      Accept: "*/*",
    },
    5000,
    fetchFn
  );

  const finalUrlStr = res.url || targetUrl.toString();
  const validatedFinal = validateExternalStreamUrl(finalUrlStr);
  if (!validatedFinal) {
    await res.body?.cancel();
    throw new Error("Resolved stream host is not allowed");
  }

  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  const isPlaylistText =
    contentType.includes("scpls") ||
    contentType.includes("mpegurl") ||
    contentType.includes("text/plain") ||
    /\.(pls|m3u)(\?|$)/i.test(validatedFinal.pathname);

  let streamUrl = validatedFinal.toString();
  let hls = /\.m3u8(\?|$)/i.test(streamUrl) || contentType.includes("application/vnd.apple.mpegurl");

  if (isPlaylistText && res.body) {
    const reader = res.body.getReader();
    try {
      const sample = await readExactBytes(reader, 16384);
      const text = new TextDecoder("utf-8", { fatal: false }).decode(sample);
      if (
        /#EXT-X-VERSION/i.test(text) ||
        /#EXT-X-STREAM-INF/i.test(text) ||
        /#EXT-X-TARGETDURATION/i.test(text)
      ) {
        hls = true;
      } else {
        const extracted = extractStreamUrlFromPlaylist(text, contentType);
        if (extracted) {
          const validExtracted = validateExternalStreamUrl(extracted);
          if (validExtracted) {
            streamUrl = validExtracted.toString();
            hls = /\.m3u8(\?|$)/i.test(streamUrl);
          }
        }
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  } else {
    await res.body?.cancel();
  }

  const brRaw = Number(res.headers.get("icy-br"));
  return {
    url: targetUrl.toString(),
    streamUrl,
    name: cleanText(res.headers.get("icy-name"), 120) || null,
    genre: cleanText(res.headers.get("icy-genre"), 80) || null,
    bitrate: Number.isFinite(brRaw) && brRaw > 0 ? Math.round(brRaw) : null,
    contentType: res.headers.get("content-type"),
    hls,
    isHttps: streamUrl.startsWith("https://"),
  };
}

export async function relayRadioStream(
  targetUrl: URL,
  fetchFn: typeof fetch = fetch
): Promise<Response> {
  const upstream = await fetchStreamCandidate(
    targetUrl,
    {
      "User-Agent": USER_AGENT,
      Accept: "audio/*, application/ogg, */*;q=0.8",
    },
    null,
    fetchFn
  );

  if (upstream.url && !validateExternalStreamUrl(upstream.url)) {
    await upstream.body?.cancel();
    return new Response(JSON.stringify({ error: "Upstream redirect host is blocked" }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel();
    return new Response(
      JSON.stringify({ error: `Upstream stream returned HTTP ${upstream.status}` }),
      {
        status: 502,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }
    );
  }

  const contentType = upstream.headers.get("content-type") ?? "audio/mpeg";
  const lowerCt = contentType.toLowerCase();

  // If the upstream is a .pls or simple .m3u playlist file, unwrap and stream the underlying audio URL
  if (
    lowerCt.includes("scpls") ||
    (lowerCt.includes("mpegurl") && !/\.m3u8(\?|$)/i.test(upstream.url || targetUrl.toString()))
  ) {
    const reader = upstream.body.getReader();
    let sampleText = "";
    try {
      const sample = await readExactBytes(reader, 16384);
      sampleText = new TextDecoder("utf-8", { fatal: false }).decode(sample);
    } finally {
      await reader.cancel().catch(() => undefined);
    }

    const unwrapped = extractStreamUrlFromPlaylist(sampleText, contentType);
    if (unwrapped) {
      const validUnwrapped = validateExternalStreamUrl(unwrapped);
      if (validUnwrapped) {
        const audioUpstream = await fetchStreamCandidate(
          validUnwrapped,
          {
            "User-Agent": USER_AGENT,
            Accept: "audio/*, */*;q=0.8",
          },
          null,
          fetchFn
        );
        if (audioUpstream.ok && audioUpstream.body) {
          return new Response(audioUpstream.body, {
            status: 200,
            headers: {
              "Content-Type": normalizeAudioContentType(audioUpstream.headers.get("content-type")),
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
              "X-Remlap-Relay": "unwrapped",
            },
          });
        }
        await audioUpstream.body?.cancel();
      }
    }
  }

  // Stream response body directly without buffering, normalizing Shoutcast audio/aacp -> audio/aac
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": normalizeAudioContentType(contentType),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Remlap-Relay": "direct",
    },
  });
}
