import type { IptvChannel, IptvDirectoryResponse } from "../types";
import { validateExternalStreamUrl } from "./radio";

const USER_AGENT = "RemlapLabsIPTV/2.0 (+https://remlaplabs.com)";

const IPTV_CATEGORY_FEEDS: Record<string, string> = {
  us: "https://iptv-org.github.io/iptv/countries/us.m3u",
  news: "https://iptv-org.github.io/iptv/categories/news.m3u",
  movies: "https://iptv-org.github.io/iptv/categories/movies.m3u",
  sports: "https://iptv-org.github.io/iptv/categories/sports.m3u",
  science: "https://iptv-org.github.io/iptv/categories/science.m3u",
  documentary: "https://iptv-org.github.io/iptv/categories/documentary.m3u",
  comedy: "https://iptv-org.github.io/iptv/categories/comedy.m3u",
  classic: "https://iptv-org.github.io/iptv/categories/classic.m3u",
  animation: "https://iptv-org.github.io/iptv/categories/animation.m3u",
  music: "https://iptv-org.github.io/iptv/categories/music.m3u",
  weather: "https://iptv-org.github.io/iptv/categories/weather.m3u",
  relax: "https://iptv-org.github.io/iptv/categories/relax.m3u",
};

const MAX_MANIFEST_BYTES = 524288; // 512 KB bounded read for HLS/M3U manifests
const MAX_REDIRECT_HOPS = 5;

function cleanText(value: unknown, maxLen = 140): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function extractAttr(extinfLine: string, attrName: string): string {
  const regex = new RegExp(`${attrName}="([^"]*)"`, "i");
  const match = extinfLine.match(regex);
  return match ? cleanText(match[1], 400) : "";
}

async function readBoundedBytes(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  maxBytes: number
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;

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

    const normalizedKey = validated.toString().replace(/\/+$/, "");
    if (seenUrls.has(normalizedKey)) {
      pendingExtinf = null;
      continue;
    }

    const meta = pendingExtinf ?? "";
    pendingExtinf = null;

    // Skip streams explicitly flagged offline or geo-restricted in iptv-org metadata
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
      // Rewrite URI="..." inside #EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA, #EXT-X-I-FRAME-STREAM-INF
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

    // Non-comment line is a segment or variant playlist URI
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
        headers,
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

    // Also guard in case a custom mock fetch followed redirects automatically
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

/* ---------- Global Free-to-Air IPTV Directory (iptv-org) ---------- */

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
  const categoryKey =
    options.category && IPTV_CATEGORY_FEEDS[options.category.toLowerCase()]
      ? options.category.toLowerCase()
      : "us";
  const feedUrl = IPTV_CATEGORY_FEEDS[categoryKey];
  const query = cleanText(options.query ?? "", 80);
  const limit = Math.min(120, Math.max(1, options.limit ?? 60));
  const offset = Math.max(0, options.offset ?? 0);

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
      { "User-Agent": USER_AGENT, Accept: "text/plain, audio/x-mpegurl, */*" },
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
      // Read up to 1.5 MB of public iptv-org category M3U index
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
    { "User-Agent": USER_AGENT, Accept: "application/vnd.apple.mpegurl, audio/x-mpegurl, text/plain, */*" },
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

  // If it's a single HLS master/media stream rather than a multi-channel M3U list, wrap it as 1 channel
  if (
    /#EXT-X-STREAM-INF/i.test(text) ||
    /#EXT-X-TARGETDURATION/i.test(text)
  ) {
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

/* ---------- Edge HLS Manifest & Video Segment CORS Relay ---------- */

export async function relayIptvStream(
  targetUrl: URL,
  request: Request,
  fetchFn: typeof fetch = fetch
): Promise<Response> {
  const upstreamHeaders: Record<string, string> = {
    "User-Agent": USER_AGENT,
    Accept: "*/*",
  };

  const rangeHeader = request.headers.get("range");
  if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
    upstreamHeaders.Range = rangeHeader.trim();
  }

  let response: Response;
  let finalUrl: URL;
  try {
    const result = await fetchWithValidatedRedirects(targetUrl, upstreamHeaders, null, fetchFn);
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
  const isLikelyHlsManifest =
    lowerCt.includes("mpegurl") ||
    /\.m3u8(\?|$)/i.test(finalUrl.pathname) ||
    /\.m3u8(\?|$)/i.test(targetUrl.pathname);

  if (isLikelyHlsManifest) {
    const reader = response.body.getReader();
    let manifestText = "";
    try {
      const { bytes } = await readBoundedBytes(reader, MAX_MANIFEST_BYTES);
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

  // Binary media segment (.ts, .m4s, .aac) or On-Demand MP4/WebM stream: pipe ReadableStream directly without buffering!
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
