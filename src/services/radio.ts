import { findNearestMarket } from "../markets";
import type {
  GeoLocation,
  RadioCountry,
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

function extractMetroCity(location: GeoLocation): string | null {
  if (location.country.trim().toUpperCase() !== "US" && location.country.trim().toUpperCase() !== "CA") {
    return null;
  }
  const nearest = findNearestMarket(location.latitude, location.longitude);
  if (nearest.distanceMiles > 75) return null;
  // Turn "Chicago Metro" -> "Chicago", "Dallas–Fort Worth" -> "Dallas", "Tampa Bay" -> "Tampa"
  const raw = nearest.market.name
    .split(/\s*[/–-]\s*/)[0]
    .replace(/\s+(Metro|Area|Bay)$/i, "")
    .trim();
  return raw.length >= 3 ? raw : null;
}

function looksLikeTerrestrialBroadcast(st: RadioStation): boolean {
  const name = st.name;
  // Frequency patterns (e.g. 91.5, 103.5, 670, 720, 1000) or FM/AM or US/CA call signs (WBEZ, WSCR, KEXP, WGN)
  if (/\b\d{2,3}\.\d\b/.test(name)) return true;
  if (/\b(FM|AM|HD[1-4]|NPR|BBC|CBC|PBS)\b/i.test(name)) return true;
  if (/\b[WK][A-Z]{2,3}(?:-[FA]M)?\b/.test(name)) return true;
  if (st.tags.some((t) => t === "npr" || t === "public radio" || t === "local radio" || t === "local news")) {
    return true;
  }
  return false;
}

function stationDedupeSignature(st: RadioStation): string {
  // Collapse multiple bitrate/format mirrors of the same broadcast station (e.g., "WFMT 98.7 (MP3)" vs "(AAC)")
  const callMatch = st.name.match(/\b([WK][A-Z]{2,3})(?:-[FA]M)?\b/);
  const freqMatch = st.name.match(/\b(\d{2,3}\.\d|\d{3,4}\s*(?:AM|FM))\b/i);
  if (callMatch && freqMatch) {
    return `cf:${callMatch[1].toUpperCase()}:${freqMatch[1].replace(/\s+/g, "").toUpperCase()}`;
  }
  const simplified = st.name
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(mp3|aac|aac\+|hls|stream|live|hd\d?|64|96|128|192|256|320|kbps)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return simplified.length >= 4 ? `nm:${simplified}` : `id:${st.id}`;
}

export async function fetchLocalRadioStations(
  location: GeoLocation,
  ctx: ExecutionContext,
  limit = 60,
  fetchFn: typeof fetch = fetch
): Promise<RadioSearchResponse> {
  const safeLimit = Math.max(12, Math.min(100, limit));
  const cc = location.country.trim().toUpperCase();
  const state = location.region.trim();
  const city = location.city.trim();
  const metroCity = extractMetroCity(location);
  const metroDiffers =
    Boolean(metroCity) && metroCity!.toLowerCase() !== city.toLowerCase();

  const locationLabel = [location.city, location.regionCode || location.region || location.country]
    .filter(Boolean)
    .join(", ");

  const cacheKeyUrl = `https://cache.remlaplabs.internal/radio/local/v2/${encodeURIComponent(
    `${cc}:${state}:${city}:${metroCity ?? ""}:${location.latitude.toFixed(2)}:${location.longitude.toFixed(2)}:${safeLimit}`
  )}`;
  const cacheKey = new Request(cacheKeyUrl);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    return (await cached.json()) as RadioSearchResponse;
  }

  const queries: string[] = [];

  // 1. State / region stations ordered by both recent clicks AND all-time votes (captures iconic stations)
  if (cc && state) {
    const byClicks = new URLSearchParams({
      countrycode: cc,
      state,
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "100",
    });
    queries.push(`/json/stations/search?${byClicks.toString()}`);

    const byVotes = new URLSearchParams({
      countrycode: cc,
      state,
      hidebroken: "true",
      order: "votes",
      reverse: "true",
      limit: "100",
    });
    queries.push(`/json/stations/search?${byVotes.toString()}`);
  }

  // 2. Exact city matches by station name and tag
  if (city && city.length >= 2) {
    const byName = new URLSearchParams({
      name: city,
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "40",
    });
    if (cc) byName.set("countrycode", cc);
    queries.push(`/json/stations/search?${byName.toString()}`);

    const byTag = new URLSearchParams({
      tag: city.toLowerCase(),
      hidebroken: "true",
      order: "votes",
      reverse: "true",
      limit: "40",
    });
    if (cc) byTag.set("countrycode", cc);
    queries.push(`/json/stations/search?${byTag.toString()}`);
  }

  // 3. Nearby major metro matches (e.g., Naperville -> Chicago, Plano -> Dallas)
  if (metroDiffers && metroCity) {
    const metroByName = new URLSearchParams({
      name: metroCity,
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "50",
    });
    if (cc) metroByName.set("countrycode", cc);
    queries.push(`/json/stations/search?${metroByName.toString()}`);

    const metroByTag = new URLSearchParams({
      tag: metroCity.toLowerCase(),
      hidebroken: "true",
      order: "votes",
      reverse: "true",
      limit: "50",
    });
    if (cc) metroByTag.set("countrycode", cc);
    queries.push(`/json/stations/search?${metroByTag.toString()}`);
  }

  // 4. Country fallback when state/region is unavailable (e.g., Singapore, some international cities)
  if (cc && (!state || queries.length < 2)) {
    const byCountry = new URLSearchParams({
      countrycode: cc,
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "60",
    });
    queries.push(`/json/stations/search?${byCountry.toString()}`);
  }

  if (queries.length === 0) {
    queries.push("/json/stations/topclick/60?hidebroken=true");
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

  // If sparse, fall back to country top stations
  if (rawAll.length < 20 && cc) {
    try {
      const fallbackParams = new URLSearchParams({
        countrycode: cc,
        hidebroken: "true",
        order: "clickcount",
        reverse: "true",
        limit: "60",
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
  const metroLower = metroCity ? metroCity.toLowerCase() : "";
  const stateLower = state.toLowerCase();
  const refLoc = { latitude: location.latitude, longitude: location.longitude };

  const normalized = deduplicateStations(
    rawAll
      .filter((r) => r.lastcheckok !== 0)
      .map((r) => normalizeStation(r, refLoc))
      .filter((st): st is RadioStation => st !== null)
  );

  const scoreStation = (st: RadioStation): number => {
    let s = Math.log10(Math.max(10, st.clickCount * 8 + st.votes * 2)) * 22;
    if (st.isHttps) s += 6;
    if (st.bitrate >= 96) s += 5;
    if (st.favicon) s += 3;
    if (looksLikeTerrestrialBroadcast(st)) s += 18;

    const haystack = `${st.name} ${st.state} ${st.tags.join(" ")}`.toLowerCase();
    if (cityLower && haystack.includes(cityLower)) s += 42;
    else if (metroLower && haystack.includes(metroLower)) s += 34;

    if (stateLower && st.state.toLowerCase().includes(stateLower)) s += 14;

    // Gentle distance boost so geo-tagged internet streams don't bury iconic FM/AM stations lacking geo_lat
    if (st.distanceMiles !== null) {
      if (st.distanceMiles <= 35) s += 24;
      else if (st.distanceMiles <= 80) s += 14;
      else if (st.distanceMiles <= 160) s += 4;
      else if (st.distanceMiles > 250) s -= 26;
    }
    return s;
  };

  normalized.sort((a, b) => scoreStation(b) - scoreStation(a));

  // Collapse near-duplicate mirrors of the same broadcast station, keeping the highest-ranked version
  const seenSignatures = new Set<string>();
  const diverseStations: RadioStation[] = [];
  for (const st of normalized) {
    const sig = stationDedupeSignature(st);
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);
    diverseStations.push(st);
  }

  const payload: RadioSearchResponse = {
    stations: diverseStations.slice(0, safeLimit),
    query: locationLabel,
    mode: "local",
    locationLabel: metroDiffers ? `${locationLabel} (${metroCity} Area)` : locationLabel,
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

  const fetchLimit = tag && !query ? Math.min(90, limit + 30) : limit;
  const searchParams = new URLSearchParams({
    hidebroken: "true",
    order,
    reverse: "true",
    limit: String(fetchLimit),
    offset: String(offset),
  });

  if (query) searchParams.set("name", query);
  if (tag) {
    searchParams.set("tag", tag);
    searchParams.set("tagExact", "true");
  }
  if (country && country.length === 2) searchParams.set("countrycode", country);
  if (language) searchParams.set("language", language);

  const cacheKey = new Request(
    `https://cache.remlaplabs.internal/radio/search/v2?${searchParams.toString()}&out=${limit}`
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

  // Filter out tag-stuffing spam stations when browsing a specific genre tag (unless the station name matches the tag)
  const filteredRows = tag
    ? rawRows.filter((r) => {
        if (r.lastcheckok === 0) return false;
        const nameLower = (r.name ?? "").toLowerCase();
        if (nameLower.includes(tag)) return true;
        const tagCount = (r.tags ?? "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean).length;
        return tagCount <= 14;
      })
    : rawRows.filter((r) => r.lastcheckok !== 0);

  const stations = deduplicateStations(
    filteredRows
      .map((r) => normalizeStation(r))
      .filter((st): st is RadioStation => st !== null)
  );

  if (tag && !query) {
    // Gently promote stations whose name explicitly reflects the chosen genre
    stations.sort((a, b) => {
      const aHit = a.name.toLowerCase().includes(tag) ? 1 : 0;
      const bHit = b.name.toLowerCase().includes(tag) ? 1 : 0;
      if (aHit !== bHit) return bHit - aHit;
      return 0;
    });
  }

  const payload: RadioSearchResponse = {
    stations: stations.slice(0, limit),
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

interface RawRadioBrowserCountry {
  name?: string;
  iso_3166_1?: string;
  stationcount?: number;
}

function formatCountryDisplayName(isoCode: string, fallbackName: string): string {
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    const resolved = dn.of(isoCode);
    if (resolved && resolved !== isoCode) return resolved;
  } catch {
    // Fallback to Radio Browser name
  }
  return cleanText(fallbackName, 64) || isoCode;
}

export async function fetchRadioCountries(
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<{ countries: RadioCountry[]; fetchedAt: string }> {
  const cacheKey = new Request("https://cache.remlaplabs.internal/radio/countries/v1");
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) {
    return (await cached.json()) as { countries: RadioCountry[]; fetchedAt: string };
  }

  let rawCountries: RawRadioBrowserCountry[] = [];
  let lastError: Error | null = null;
  for (const host of RADIO_BROWSER_HOSTS) {
    try {
      const res = await fetchFn(
        `${host}/json/countries?order=stationcount&reverse=true&hidebroken=true`,
        {
          headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (!res.ok) {
        lastError = new Error(`Radio Browser ${host} returned HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as unknown;
      if (Array.isArray(data)) {
        rawCountries = data as RawRadioBrowserCountry[];
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  if (rawCountries.length === 0 && lastError) {
    throw lastError;
  }

  const byCode = new Map<string, RadioCountry>();
  for (const row of rawCountries) {
    const code = cleanText(row.iso_3166_1, 4).toUpperCase();
    const count =
      typeof row.stationcount === "number" && Number.isFinite(row.stationcount)
        ? Math.round(row.stationcount)
        : 0;
    if (!/^[A-Z]{2}$/.test(code) || count <= 0) continue;
    const existing = byCode.get(code);
    if (existing) {
      existing.stationCount += count;
    } else {
      byCode.set(code, {
        code,
        name: formatCountryDisplayName(code, row.name ?? code),
        stationCount: count,
      });
    }
  }

  const countries = Array.from(byCode.values()).sort((a, b) => a.name.localeCompare(b.name));
  const payload = {
    countries,
    fetchedAt: new Date().toISOString(),
  };

  ctx.waitUntil(
    cache.put(
      cacheKey,
      new Response(JSON.stringify(payload), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=43200",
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
