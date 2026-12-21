import type {
  IptvChannel,
  IptvDirectoryResponse,
  IptvVerifyResult,
  PlutoGuideChannel,
  PlutoGuideResponse,
  PlutoTimelineItem,
} from "../types";
import { validateExternalStreamUrl } from "./radio";

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const IPTV_CATEGORY_FEEDS: Record<string, string> = {
  us: "https://iptv-org.github.io/iptv/countries/us.m3u",
  entertainment: "https://iptv-org.github.io/iptv/categories/entertainment.m3u",
  news: "https://iptv-org.github.io/iptv/categories/news.m3u",
  movies: "https://iptv-org.github.io/iptv/categories/movies.m3u",
  sports: "https://iptv-org.github.io/iptv/categories/sports.m3u",
  science: "https://iptv-org.github.io/iptv/categories/science.m3u",
  documentary: "https://iptv-org.github.io/iptv/categories/documentary.m3u",
  comedy: "https://iptv-org.github.io/iptv/categories/comedy.m3u",
  classic: "https://iptv-org.github.io/iptv/categories/classic.m3u",
  animation: "https://iptv-org.github.io/iptv/categories/animation.m3u",
  auto: "https://iptv-org.github.io/iptv/categories/auto.m3u",
  outdoor: "https://iptv-org.github.io/iptv/categories/outdoor.m3u",
  music: "https://iptv-org.github.io/iptv/categories/music.m3u",
  weather: "https://iptv-org.github.io/iptv/categories/weather.m3u",
  relax: "https://iptv-org.github.io/iptv/categories/relax.m3u",
};

const MAX_MANIFEST_BYTES = 524288; // 512 KB bounded read for HLS/M3U manifests
const MAX_REDIRECT_HOPS = 5;

interface PlutoBootSession {
  sessionToken: string;
  stitcher: string;
  stitcherParams: string;
}

interface RawPlutoApiChannel {
  _id?: string;
  name?: string;
  number?: number;
  category?: string;
  summary?: string;
  isStitched?: boolean;
  colorLogoPNG?: { path?: string };
  solidLogoPNG?: { path?: string };
  logo?: { path?: string };
  timelines?: Array<{
    start?: string;
    stop?: string;
    title?: string;
    episode?: {
      name?: string;
      description?: string;
    };
  }>;
}

function cleanText(value: unknown, maxLen = 140): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function extractAttr(extinfLine: string, attrName: string): string {
  const regex = new RegExp(`${attrName}="([^"]*)"`, "i");
  const match = extinfLine.match(regex);
  return match ? cleanText(match[1], 400) : "";
}

function buildUpstreamHeaders(targetUrl: URL, extraHeaders: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    "User-Agent": BROWSER_USER_AGENT,
    Accept: "*/*",
    ...extraHeaders,
  };
  const host = targetUrl.hostname.toLowerCase();
  if (host.endsWith(".pluto.tv") || host === "pluto.tv" || host.endsWith(".plutotv.net")) {
    headers.Origin = "https://pluto.tv";
    headers.Referer = "https://pluto.tv/";
  }
  return headers;
}

/**
 * Extracts a 24-hex-char Pluto TV channel ID from legacy jmp2.uk redirectors
 * or unauthenticated Pluto v1 master URLs (without touching signed v2 JWT URLs).
 */
export function extractPlutoChannelId(targetUrl: URL): string | null {
  const host = targetUrl.hostname.toLowerCase();
  if (host === "jmp2.uk" || host.endsWith(".jmp2.uk")) {
    const m = targetUrl.pathname.match(/\/plu-([0-9a-f]{24})\.m3u8/i);
    if (m) return m[1].toLowerCase();
  }
  if (
    (host.endsWith(".pluto.tv") || host === "pluto.tv") &&
    !targetUrl.searchParams.has("jwt")
  ) {
    const m = targetUrl.pathname.match(/\/channel\/([0-9a-f]{24})\/master\.m3u8/i);
    if (m) return m[1].toLowerCase();
  }
  return null;
}

async function readBoundedBytes(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  maxBytes: number,
  initialChunk?: Uint8Array
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;

  if (initialChunk && initialChunk.byteLength > 0) {
    if (initialChunk.byteLength > maxBytes) {
      chunks.push(initialChunk.subarray(0, maxBytes));
      total = maxBytes;
      truncated = true;
    } else {
      chunks.push(initialChunk);
      total = initialChunk.byteLength;
    }
  }

  while (total < maxBytes) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    const remaining = maxBytes - total;
    if (value.byteLength > remaining) {
      chunks.push(value.subarray(0, remaining));
      total += remaining;
      truncated = true;
      break;
    }
    chunks.push(value);
    total += value.byteLength;
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes: out, truncated };
}

function startsWithExtM3u(chunk: Uint8Array): boolean {
  // Skip UTF-8 BOM and leading ASCII whitespace
  let idx = 0;
  if (
    chunk.byteLength >= 3 &&
    chunk[0] === 0xef &&
    chunk[1] === 0xbb &&
    chunk[2] === 0xbf
  ) {
    idx = 3;
  }
  while (
    idx < chunk.byteLength &&
    (chunk[idx] === 0x20 || chunk[idx] === 0x09 || chunk[idx] === 0x0a || chunk[idx] === 0x0d)
  ) {
    idx++;
  }
  // "#EXTM3U" = [0x23, 0x45, 0x58, 0x54, 0x4d, 0x33, 0x55]
  const sig = [0x23, 0x45, 0x58, 0x54, 0x4d, 0x33, 0x55];
  if (chunk.byteLength - idx < sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (chunk[idx + i] !== sig[i]) return false;
  }
  return true;
}

/* ---------- Pluto TV v4 Boot JWT Session & Live Guide ---------- */

async function getPlutoBootSession(
  channelId: string,
  ctx?: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<PlutoBootSession> {
  const cache = caches.default;
  const cacheKey = new Request("https://cache.remlaplabs.internal/iptv/pluto-boot-session-v4");

  if (fetchFn === fetch) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const parsed = (await cached.json()) as PlutoBootSession;
      if (parsed?.sessionToken && parsed?.stitcher) {
        return parsed;
      }
    }
  }

  const clientId = crypto.randomUUID();
  const bootUrl = new URL("https://boot.pluto.tv/v4/start");
  bootUrl.searchParams.set("appName", "web");
  bootUrl.searchParams.set("appVersion", "8.0.0");
  bootUrl.searchParams.set("deviceVersion", "131.0.0");
  bootUrl.searchParams.set("deviceModel", "web");
  bootUrl.searchParams.set("deviceMake", "chrome");
  bootUrl.searchParams.set("deviceType", "web");
  bootUrl.searchParams.set("clientID", clientId);
  bootUrl.searchParams.set("clientModelNumber", "1.0.0");
  bootUrl.searchParams.set("channelID", channelId);
  bootUrl.searchParams.set("serverSideAds", "false");

  const { response } = await fetchWithValidatedRedirects(
    bootUrl,
    buildUpstreamHeaders(bootUrl),
    7000,
    fetchFn
  );

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Pluto boot endpoint returned HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    sessionToken?: string;
    stitcherParams?: string;
    servers?: { stitcher?: string };
  };

  if (!data.sessionToken) {
    throw new Error("Pluto boot response missing sessionToken");
  }

  const session: PlutoBootSession = {
    sessionToken: data.sessionToken,
    stitcher:
      data.servers?.stitcher ||
      "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv",
    stitcherParams:
      data.stitcherParams ||
      `advertisingId=&appName=web&appVersion=8.0.0&deviceDNT=0&deviceId=${clientId}&deviceMake=chrome&deviceModel=web&deviceType=web&deviceVersion=131.0.0&serverSideAds=false`,
  };

  if (fetchFn === fetch && ctx) {
    const cacheRes = new Response(JSON.stringify(session), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=1200", // 20-minute JWT cache
      },
    });
    ctx.waitUntil(cache.put(cacheKey, cacheRes));
  }

  return session;
}

export async function buildPlutoMasterUrl(
  channelId: string,
  ctx?: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<URL> {
  if (!/^[0-9a-f]{24}$/i.test(channelId)) {
    throw new Error("Invalid Pluto channel identifier");
  }
  const cleanId = channelId.toLowerCase();
  const boot = await getPlutoBootSession(cleanId, ctx, fetchFn);
  const stitcherBase = boot.stitcher.replace(/\/+$/, "");
  const full = `${stitcherBase}/v2/stitch/hls/channel/${cleanId}/master.m3u8?${boot.stitcherParams}&jwt=${encodeURIComponent(boot.sessionToken)}&masterJWTPassthrough=true`;
  const validated = validateExternalStreamUrl(full);
  if (!validated) {
    throw new Error("Constructed Pluto stitcher URL failed validation");
  }
  return validated;
}

export async function fetchPlutoLiveGuide(
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<PlutoGuideResponse> {
  const cache = caches.default;
  const bucket30m = Math.floor(Date.now() / 300000); // 5-minute edge cache bucket
  const cacheKey = new Request(`https://cache.remlaplabs.internal/iptv/pluto-guide/${bucket30m}`);

  if (fetchFn === fetch) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return (await cached.json()) as PlutoGuideResponse;
    }
  }

  const now = Date.now();
  const startIso = new Date(now - 30 * 60000).toISOString();
  const stopIso = new Date(now + 4 * 3600000).toISOString();
  const apiUrl = new URL("https://api.pluto.tv/v2/channels");
  apiUrl.searchParams.set("start", startIso);
  apiUrl.searchParams.set("stop", stopIso);

  const { response } = await fetchWithValidatedRedirects(
    apiUrl,
    buildUpstreamHeaders(apiUrl),
    9000,
    fetchFn
  );

  if (!response.ok) {
    await response.body?.cancel();
    return { channels: [], fetchedAt: new Date().toISOString() };
  }

  const rawChannels = (await response.json()) as RawPlutoApiChannel[];
  const channels: PlutoGuideChannel[] = [];

  for (const raw of Array.isArray(rawChannels) ? rawChannels : []) {
    const plutoId = cleanText(raw._id, 32).toLowerCase();
    if (!/^[0-9a-f]{24}$/.test(plutoId)) continue;
    if (raw.isStitched === false) continue;

    const name = cleanText(raw.name, 96);
    if (!name) continue;
    const number = typeof raw.number === "number" && raw.number > 0 ? raw.number : 0;
    if (number <= 0) continue;

    const rawLogo =
      raw.colorLogoPNG?.path || raw.solidLogoPNG?.path || raw.logo?.path || "";
    const httpsLogo = rawLogo.startsWith("http://")
      ? `https://${rawLogo.slice(7)}`
      : rawLogo;
    const logo =
      httpsLogo.startsWith("https://") && validateExternalStreamUrl(httpsLogo)
        ? httpsLogo
        : null;

    const timelines: PlutoTimelineItem[] = [];
    for (const tl of Array.isArray(raw.timelines) ? raw.timelines.slice(0, 8) : []) {
      const startMs = tl.start ? Date.parse(tl.start) : NaN;
      const endMs = tl.stop ? Date.parse(tl.stop) : NaN;
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;
      const showTitle = cleanText(tl.title, 110) || name;
      const epName = cleanText(tl.episode?.name, 110);
      const combinedTitle =
        epName && epName.toLowerCase() !== showTitle.toLowerCase()
          ? `${showTitle}: ${epName}`
          : showTitle;
      timelines.push({
        title: combinedTitle,
        episodeTitle: epName || null,
        description: cleanText(tl.episode?.description || raw.summary, 280),
        startMs,
        endMs,
      });
    }

    channels.push({
      plutoId,
      number,
      name,
      category: cleanText(raw.category, 48) || "Entertainment",
      summary: cleanText(raw.summary, 240),
      logo,
      timelines,
    });
  }

  channels.sort((a, b) => a.number - b.number);

  const payload: PlutoGuideResponse = {
    channels,
    fetchedAt: new Date().toISOString(),
  };

  if (fetchFn === fetch) {
    const toCache = new Response(JSON.stringify(payload), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    });
    ctx.waitUntil(cache.put(cacheKey, toCache));
  }

  return payload;
}

/* ---------- M3U Playlist Parser ---------- */

export function parseM3uChannels(
  m3uText: string,
  defaultCategory = "General",
  requireHttps = true
): IptvChannel[] {
  const lines = m3uText.split(/\r?\n/);
  const channels: IptvChannel[] = [];
  const seenUrls = new Set<string>();

  let pendingExtinf: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF:")) {
      pendingExtinf = line;
      continue;
    }

    if (line.startsWith("#")) {
      continue;
    }

    const validated = validateExternalStreamUrl(line);
    if (!validated) {
      pendingExtinf = null;
      continue;
    }

    const isHttps = validated.protocol === "https:";
    if (requireHttps && !isHttps) {
      pendingExtinf = null;
      continue;
    }

    // Skip raw bare-IP MPEG-TS streams that frequently time out in browsers
    if (/^\d+\.\d+\.\d+\.\d+$/.test(validated.hostname) && /\.ts(\?|$)/i.test(validated.pathname)) {
      pendingExtinf = null;
      continue;
    }

    const normalizedKey = validated.toString().replace(/\/+$/, "");
    if (seenUrls.has(normalizedKey)) {
      pendingExtinf = null;
      continue;
    }

    const meta = pendingExtinf ?? "";
    pendingExtinf = null;

    if (/\[Geo-blocked\]/i.test(meta) || /\[Not 24\/7\]/i.test(meta)) {
      continue;
    }

    const commaIdx = meta.lastIndexOf(",");
    let rawTitle = commaIdx >= 0 ? meta.slice(commaIdx + 1).trim() : "";
    if (!rawTitle) {
      const seg = validated.pathname.split("/").filter(Boolean).pop() ?? "Live Stream";
      rawTitle = seg.replace(/\.(m3u8|mp4|ts)$/i, "") || "Live Stream";
    }

    const resMatch = rawTitle.match(/\((2160p|4K|1080p|720p|576p|540p|480p|360p)\)/i);
    const resolution = resMatch ? resMatch[1].toUpperCase().replace(/P$/, "p") : null;

    const cleanName = cleanText(
      rawTitle
        .replace(/\((2160p|4K|1080p|720p|576p|540p|480p|360p)\)/gi, "")
        .replace(/\[[^\]]*\]/g, ""),
      96
    );
    if (!cleanName) continue;

    const tvgId = extractAttr(meta, "tvg-id");
    const logoRaw = extractAttr(meta, "tvg-logo");
    const validLogo =
      logoRaw.startsWith("https://") && validateExternalStreamUrl(logoRaw) ? logoRaw : null;

    const groupRaw = extractAttr(meta, "group-title");
    const primaryGroup =
      cleanText(groupRaw.split(";")[0] ?? "", 40) || cleanText(defaultCategory, 40) || "General";

    const countryMatch = tvgId.match(/\.([a-z]{2})(?:@|$)/i);
    const country = countryMatch ? countryMatch[1].toUpperCase() : "";
    const plutoId = extractPlutoChannelId(validated);

    seenUrls.add(normalizedKey);
    channels.push({
      id: tvgId || `ch-${channels.length + 1}-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      name: cleanName,
      streamUrl: validated.toString(),
      logo: validLogo,
      category: primaryGroup,
      resolution,
      country,
      isHttps,
      plutoId,
    });
  }

  return channels;
}

/* ---------- HLS Manifest URI Rewriter for Edge Stream Relay ---------- */

function buildProxyUri(rawUri: string, baseManifestUrl: URL, proxyPath: string): string {
  const trimmed = rawUri.trim();
  if (!trimmed || trimmed.startsWith("data:")) return trimmed;
  let resolved: URL;
  try {
    resolved = new URL(trimmed, baseManifestUrl);
  } catch {
    return trimmed;
  }
  const validated = validateExternalStreamUrl(resolved.toString());
  if (!validated) return "";

  // Optimization: Pluto's siloh-*.plutotv.net media/key CDN natively serves Access-Control-Allow-Origin: *,
  // so non-manifest (.ts / .key) assets can stream directly from Pluto's CDN at full bitrate while keeping <video crossorigin="anonymous"> CORS-clean!
  const host = validated.hostname.toLowerCase();
  if (
    host.endsWith(".plutotv.net") &&
    !/\.m3u8(\?|$)/i.test(validated.pathname)
  ) {
    return validated.toString();
  }

  return `${proxyPath}?url=${encodeURIComponent(validated.toString())}`;
}

export function rewriteHlsManifest(
  manifestText: string,
  baseManifestUrl: URL,
  proxyPath = "/api/iptv/stream"
): string {
  const lines = manifestText.split(/\r?\n/);
  const out: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      out.push(line);
      continue;
    }

    if (trimmed.startsWith("#")) {
      if (trimmed.includes('URI="')) {
        const rewrittenTag = line.replace(/URI="([^"]+)"/g, (_full, uriVal: string) => {
          const proxied = buildProxyUri(uriVal, baseManifestUrl, proxyPath);
          return proxied ? `URI="${proxied}"` : 'URI=""';
        });
        out.push(rewrittenTag);
      } else {
        out.push(line);
      }
      continue;
    }

    const proxied = buildProxyUri(trimmed, baseManifestUrl, proxyPath);
    if (proxied) {
      out.push(proxied);
    }
  }

  return out.join("\n");
}

/* ---------- SSRF-Safe Redirect-Validating Fetch ---------- */

async function fetchWithValidatedRedirects(
  initialUrl: URL,
  headers: Record<string, string>,
  timeoutMs: number | null,
  fetchFn: typeof fetch
): Promise<{ response: Response; finalUrl: URL }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const controller = timeoutMs ? new AbortController() : null;
    const timer =
      controller && timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : null;

    let res: Response;
    try {
      res = await fetchFn(currentUrl.toString(), {
        method: "GET",
        headers: buildUpstreamHeaders(currentUrl, headers),
        redirect: "manual",
        signal: controller?.signal,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await res.body?.cancel();
      if (!location) {
        throw new Error("Upstream redirect missing Location header");
      }
      let nextCandidate: URL;
      try {
        nextCandidate = new URL(location, currentUrl);
      } catch {
        throw new Error("Upstream redirect Location is invalid");
      }
      const validatedNext = validateExternalStreamUrl(nextCandidate.toString());
      if (!validatedNext) {
        throw new Error("Upstream redirect target is blocked");
      }
      currentUrl = validatedNext;
      continue;
    }

    if (res.url) {
      const validatedFinal = validateExternalStreamUrl(res.url);
      if (!validatedFinal) {
        await res.body?.cancel();
        throw new Error("Upstream final URL is blocked");
      }
      currentUrl = validatedFinal;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error("Too many upstream redirects");
}

/* ---------- Global Free-to-Air & Pluto TV Directory ---------- */

export async function fetchIptvDirectory(
  options: {
    category?: string;
    query?: string;
    limit?: number;
    offset?: number;
  },
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<IptvDirectoryResponse> {
  const requestedCat = (options.category ?? "pluto").toLowerCase();
  const query = cleanText(options.query ?? "", 80);
  const limit = Math.min(120, Math.max(1, options.limit ?? 60));
  const offset = Math.max(0, options.offset ?? 0);

  // Primary Verified Catalog: Live Pluto TV 470+ FAST Channels with Live EPG!
  if (requestedCat === "pluto") {
    const guide = await fetchPlutoLiveGuide(ctx, fetchFn);
    const now = Date.now();
    let mapped: IptvChannel[] = guide.channels.map((ch) => {
      const activeSlot =
        ch.timelines.find((t) => now >= t.startMs && now < t.endMs) ?? ch.timelines[0];
      return {
        id: `pluto-${ch.plutoId}`,
        name: ch.name,
        streamUrl: `https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/${ch.plutoId}/master.m3u8`,
        logo: ch.logo,
        category: ch.category,
        resolution: "HD",
        country: "US",
        isHttps: true,
        plutoId: ch.plutoId,
        onNowTitle: activeSlot ? activeSlot.title : null,
        onNowDesc: activeSlot ? activeSlot.description : ch.summary,
      };
    });

    if (query) {
      const qLower = query.toLowerCase();
      mapped = mapped.filter(
        (ch) =>
          ch.name.toLowerCase().includes(qLower) ||
          ch.category.toLowerCase().includes(qLower) ||
          (ch.onNowTitle && ch.onNowTitle.toLowerCase().includes(qLower))
      );
    }

    return {
      channels: mapped.slice(offset, offset + limit),
      category: "pluto",
      query,
      total: mapped.length,
      fetchedAt: guide.fetchedAt,
    };
  }

  const categoryKey = IPTV_CATEGORY_FEEDS[requestedCat] ? requestedCat : "us";
  const feedUrl = IPTV_CATEGORY_FEEDS[categoryKey];

  const cache = caches.default;
  const cacheKey = new Request(`https://cache.remlaplabs.internal/iptv/feed/${categoryKey}`);

  let m3uText: string | null = null;
  if (fetchFn === fetch) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      m3uText = await cached.text();
    }
  }

  if (m3uText === null) {
    const { response } = await fetchWithValidatedRedirects(
      new URL(feedUrl),
      { Accept: "text/plain, audio/x-mpegurl, */*" },
      8000,
      fetchFn
    );

    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return {
        channels: [],
        category: categoryKey,
        query,
        total: 0,
        fetchedAt: new Date().toISOString(),
      };
    }

    const reader = response.body.getReader();
    try {
      const { bytes } = await readBoundedBytes(reader, 1572864);
      m3uText = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    } finally {
      await reader.cancel().catch(() => undefined);
    }

    if (fetchFn === fetch && m3uText) {
      const toCache = new Response(m3uText, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=1800",
        },
      });
      ctx.waitUntil(cache.put(cacheKey, toCache));
    }
  }

  const labelCategory =
    categoryKey === "us"
      ? "United States"
      : categoryKey.charAt(0).toUpperCase() + categoryKey.slice(1);
  let parsed = parseM3uChannels(m3uText, labelCategory, true);

  if (query) {
    const qLower = query.toLowerCase();
    parsed = parsed.filter(
      (ch) =>
        ch.name.toLowerCase().includes(qLower) ||
        ch.category.toLowerCase().includes(qLower) ||
        ch.country.toLowerCase() === qLower
    );
  }

  const total = parsed.length;
  const page = parsed.slice(offset, offset + limit);

  return {
    channels: page,
    category: categoryKey,
    query,
    total,
    fetchedAt: new Date().toISOString(),
  };
}

/* ---------- Custom M3U URL Importer ---------- */

export async function fetchCustomM3uPlaylist(
  targetUrl: URL,
  fetchFn: typeof fetch = fetch
): Promise<{ channels: IptvChannel[]; url: string }> {
  const { response, finalUrl } = await fetchWithValidatedRedirects(
    targetUrl,
    { Accept: "application/vnd.apple.mpegurl, audio/x-mpegurl, text/plain, */*" },
    7000,
    fetchFn
  );

  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`Playlist URL returned HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  let text = "";
  try {
    const { bytes } = await readBoundedBytes(reader, MAX_MANIFEST_BYTES);
    text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  if (/#EXT-X-STREAM-INF/i.test(text) || /#EXT-X-TARGETDURATION/i.test(text)) {
    const fallbackName =
      finalUrl.pathname
        .split("/")
        .filter(Boolean)
        .pop()
        ?.replace(/\.(m3u8|m3u)$/i, "") || "Custom HLS Channel";
    return {
      url: finalUrl.toString(),
      channels: [
        {
          id: `custom-${Date.now()}`,
          name: cleanText(fallbackName, 80),
          streamUrl: finalUrl.toString(),
          logo: null,
          category: "Custom",
          resolution: "HD",
          country: "",
          isHttps: finalUrl.protocol === "https:",
        },
      ],
    };
  }

  const channels = parseM3uChannels(text, "Custom", false);
  return {
    url: finalUrl.toString(),
    channels: channels.slice(0, 250),
  };
}

/* ---------- Live Signal Health Probe ---------- */

export async function verifyIptvStream(
  targetUrl: URL,
  ctx?: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<IptvVerifyResult> {
  try {
    const plutoId = extractPlutoChannelId(targetUrl);
    const effectiveUrl = plutoId
      ? await buildPlutoMasterUrl(plutoId, ctx, fetchFn)
      : targetUrl;

    const { response } = await fetchWithValidatedRedirects(effectiveUrl, {}, 4500, fetchFn);
    const ct = response.headers.get("content-type");
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return {
        ok: false,
        isHls: false,
        status: response.status,
        contentType: ct,
        reason: `HTTP ${response.status}`,
      };
    }

    const reader = response.body.getReader();
    let isHls = false;
    let hasBytes = false;
    try {
      const { bytes } = await readBoundedBytes(reader, 1024);
      hasBytes = bytes.byteLength > 0;
      isHls = startsWithExtM3u(bytes);
    } finally {
      await reader.cancel().catch(() => undefined);
    }

    const isMedia =
      isHls ||
      Boolean(ct && /^(video|audio)\//i.test(ct)) ||
      (hasBytes && response.status === 200);

    return {
      ok: isMedia,
      isHls,
      status: response.status,
      contentType: ct,
    };
  } catch (err) {
    return {
      ok: false,
      isHls: false,
      status: 0,
      contentType: null,
      reason: err instanceof Error ? err.message : "Timeout or unreachable",
    };
  }
}

/* ---------- Edge HLS Manifest & Video Segment CORS Relay ---------- */

export async function relayPlutoChannelStream(
  channelId: string,
  request: Request,
  ctx?: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<Response> {
  try {
    const masterUrl = await buildPlutoMasterUrl(channelId, ctx, fetchFn);
    return relayIptvStream(masterUrl, request, ctx, fetchFn);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Pluto stream unavailable";
    return new Response(JSON.stringify({ error: message }), {
      status: 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
}

export async function relayIptvStream(
  targetUrl: URL,
  request: Request,
  ctxOrFetch?: ExecutionContext | typeof fetch,
  maybeFetch: typeof fetch = fetch
): Promise<Response> {
  const ctx = typeof ctxOrFetch === "function" ? undefined : ctxOrFetch;
  const fetchFn = typeof ctxOrFetch === "function" ? ctxOrFetch : maybeFetch;

  // Transparently upgrade jmp2.uk/plu-<id>.m3u8 & legacy Pluto v1 links into authenticated Pluto v4 JWT streams!
  const detectedPlutoId = extractPlutoChannelId(targetUrl);
  let effectiveTarget = targetUrl;
  if (detectedPlutoId) {
    try {
      effectiveTarget = await buildPlutoMasterUrl(detectedPlutoId, ctx, fetchFn);
    } catch {
      effectiveTarget = targetUrl;
    }
  }

  const upstreamHeaders: Record<string, string> = {};
  const rangeHeader = request.headers.get("range");
  if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
    upstreamHeaders.Range = rangeHeader.trim();
  }

  let response: Response;
  let finalUrl: URL;
  try {
    const result = await fetchWithValidatedRedirects(
      effectiveTarget,
      upstreamHeaders,
      null,
      fetchFn
    );
    response = result.response;
    finalUrl = result.finalUrl;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upstream stream unreachable";
    const status = message.includes("blocked") ? 403 : 502;
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  if (!response.ok || !response.body) {
    await response.body?.cancel();
    return new Response(
      JSON.stringify({ error: `Upstream video stream returned HTTP ${response.status}` }),
      {
        status: 502,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }

  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  const lowerCt = contentType.toLowerCase();

  // Fast-path binary pass-through for explicit video/* or audio/* (except audio/x-mpegurl / audio/mpegurl!)
  const isExplicitBinaryMedia =
    (lowerCt.startsWith("video/") || lowerCt.startsWith("audio/")) &&
    !lowerCt.includes("mpegurl");

  if (!isExplicitBinaryMedia) {
    // Peek first chunk to detect #EXTM3U regardless of URL extension or misconfigured Content-Type!
    const reader = response.body.getReader();
    const firstRead = await reader.read();

    if (firstRead.done || !firstRead.value) {
      await reader.cancel().catch(() => undefined);
      return new Response("", {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    const firstChunk = firstRead.value;
    if (
      startsWithExtM3u(firstChunk) ||
      lowerCt.includes("mpegurl") ||
      /\.m3u8(\?|$)/i.test(finalUrl.pathname)
    ) {
      let manifestText = "";
      try {
        const { bytes } = await readBoundedBytes(reader, MAX_MANIFEST_BYTES, firstChunk);
        manifestText = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      } finally {
        await reader.cancel().catch(() => undefined);
      }

      if (manifestText.trimStart().startsWith("#EXTM3U")) {
        const rewritten = rewriteHlsManifest(manifestText, finalUrl, "/api/iptv/stream");
        return new Response(rewritten, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
            "X-Remlap-Iptv-Relay": "hls-manifest",
          },
        });
      }

      return new Response(manifestText, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    // Not an #EXTM3U manifest (e.g. application/octet-stream .ts segment or 16-byte AES .key):
    // Reconstruct zero-buffering ReadableStream yielding firstChunk followed by remaining reader chunks!
    let pushedFirst = false;
    const passthroughStream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (!pushedFirst) {
          pushedFirst = true;
          controller.enqueue(firstChunk);
          return;
        }
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
        } else if (value) {
          controller.enqueue(value);
        }
      },
      async cancel() {
        await reader.cancel().catch(() => undefined);
      },
    });

    const outHeaders = new Headers({
      "Content-Type": contentType,
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges, Content-Type",
      "Cache-Control": "public, max-age=30",
      "X-Remlap-Iptv-Relay": "media-stream",
    });
    for (const h of ["content-length", "content-range", "accept-ranges"]) {
      const val = response.headers.get(h);
      if (val) outHeaders.set(h, val);
    }
    return new Response(passthroughStream, {
      status: response.status,
      headers: outHeaders,
    });
  }

  // Explicit video/* or audio/* media stream (e.g. video/mp2t or video/mp4): pipe directly!
  const outHeaders = new Headers({
    "Content-Type": contentType,
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges, Content-Type",
    "Cache-Control": "public, max-age=30",
    "X-Remlap-Iptv-Relay": "media-stream",
  });

  for (const passthroughHeader of ["content-length", "content-range", "accept-ranges"]) {
    const val = response.headers.get(passthroughHeader);
    if (val) outHeaders.set(passthroughHeader, val);
  }

  return new Response(response.body, {
    status: response.status,
    headers: outHeaders,
  });
}
