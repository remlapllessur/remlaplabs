import type { GalleryAlbumData, GalleryOrientation, GalleryPhoto } from "../types";

export const DEFAULT_GALLERY_ALBUM_URL = "https://photos.app.goo.gl/qpfK1ZZNxJ2mafKB8";

const GALLERY_CACHE_TTL_SECONDS = 600; // 10 minutes
const GOOGLE_PHOTOS_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const ALLOWED_ALBUM_HOSTS = new Set(["photos.app.goo.gl", "photos.google.com"]);

export function validateGalleryAlbumUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_ALBUM_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function stripSizeParams(rawUrl: string): string {
  const eqIndex = rawUrl.indexOf("=");
  return eqIndex === -1 ? rawUrl : rawUrl.slice(0, eqIndex);
}

function classifyOrientation(width: number, height: number): GalleryOrientation {
  const maxDim = Math.max(width, height);
  if (maxDim <= 0) return "landscape";
  if (Math.abs(width - height) / maxDim <= 0.08) return "square";
  return width > height ? "landscape" : "portrait";
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .trim();
}

function extractMetaContent(html: string, property: string): string | null {
  const pattern = new RegExp(
    `<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const match = pattern.exec(html);
  if (match?.[1]) return decodeHtmlEntities(match[1]);

  const reversePattern = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`,
    "i"
  );
  const reverseMatch = reversePattern.exec(html);
  return reverseMatch?.[1] ? decodeHtmlEntities(reverseMatch[1]) : null;
}

/**
 * Extracts JSON array payloads from Google's `AF_initDataCallback({..., data:[...], ...})` blocks
 * using bracket/string balancing rather than a fragile regex.
 */
function extractInitDataPayloads(html: string): unknown[] {
  const payloads: unknown[] = [];
  const marker = "AF_initDataCallback(";
  let searchFrom = 0;

  while (searchFrom < html.length) {
    const start = html.indexOf(marker, searchFrom);
    if (start === -1) break;
    searchFrom = start + marker.length;

    const dataIdx = html.indexOf("data:", searchFrom);
    if (dataIdx === -1 || dataIdx - start > 240) continue;

    let idx = dataIdx + 5;
    while (idx < html.length && /\s/.test(html[idx])) idx++;
    if (html[idx] !== "[") continue;

    let depth = 0;
    let inString = false;
    let escaped = false;
    let endIdx = -1;

    for (let i = idx; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === "[") {
        depth++;
      } else if (ch === "]") {
        depth--;
        if (depth === 0) {
          endIdx = i + 1;
          break;
        }
      }
    }

    if (endIdx === -1) continue;
    searchFrom = endIdx;

    const slice = html.slice(idx, endIdx);
    if (!slice.includes("lh3.googleusercontent.com")) continue;

    try {
      payloads.push(JSON.parse(slice));
    } catch {
      // Ignore non-JSON payloads
    }
  }

  return payloads;
}

function buildPhotoRecord(
  id: string,
  rawUrl: string,
  rawWidth: number,
  rawHeight: number,
  takenMs: number | null,
  tzOffsetMs: number | null
): GalleryPhoto {
  const baseUrl = stripSizeParams(rawUrl);
  const width = Number.isFinite(rawWidth) && rawWidth > 0 ? Math.round(rawWidth) : 1600;
  const height = Number.isFinite(rawHeight) && rawHeight > 0 ? Math.round(rawHeight) : 1200;
  const aspectRatio = Number((width / height).toFixed(4));
  const orientation = classifyOrientation(width, height);

  let takenAt: string | null = null;
  let year: number | null = null;

  if (typeof takenMs === "number" && Number.isFinite(takenMs) && takenMs > 0) {
    const utcDate = new Date(takenMs);
    if (!Number.isNaN(utcDate.getTime())) {
      takenAt = utcDate.toISOString();
      const offset = typeof tzOffsetMs === "number" && Number.isFinite(tzOffsetMs) ? tzOffsetMs : 0;
      const localDate = new Date(takenMs + offset);
      year = localDate.getUTCFullYear();
    }
  }

  return {
    id,
    baseUrl,
    thumbUrl: `${baseUrl}=w720-no`,
    mediumUrl: `${baseUrl}=w1440-no`,
    fullUrl: `${baseUrl}=w2400-no`,
    downloadUrl: `${baseUrl}=d`,
    width,
    height,
    aspectRatio,
    orientation,
    takenAt,
    year,
  };
}

export function parseGooglePhotosAlbumHtml(
  html: string,
  sourceUrl: string,
  resolvedUrl: string,
  nowMs = Date.now()
): GalleryAlbumData {
  const payloads = extractInitDataPayloads(html);
  const seen = new Set<string>();
  const photos: GalleryPhoto[] = [];

  let albumId: string | null = null;
  let title = "Photo Gallery";
  let coverUrl: string | null = null;
  let rangeStartMs: number | null = null;
  let rangeEndMs: number | null = null;

  for (const payload of payloads) {
    if (!Array.isArray(payload)) continue;

    // Album metadata typically lives in payload[3]
    const meta = payload[3];
    if (Array.isArray(meta)) {
      if (typeof meta[0] === "string" && meta[0].length > 8) {
        albumId = meta[0];
      }
      if (typeof meta[1] === "string" && meta[1].trim().length > 0) {
        title = meta[1].trim();
      }
      if (Array.isArray(meta[2])) {
        if (typeof meta[2][0] === "number" && Number.isFinite(meta[2][0])) {
          rangeStartMs = meta[2][0];
        }
        if (typeof meta[2][1] === "number" && Number.isFinite(meta[2][1])) {
          rangeEndMs = meta[2][1];
        }
      }
      if (
        Array.isArray(meta[4]) &&
        typeof meta[4][0] === "string" &&
        meta[4][0].startsWith("https://lh3.googleusercontent.com/")
      ) {
        coverUrl = `${stripSizeParams(meta[4][0])}=w1600-no`;
      }
    }

    // Photo items typically live in payload[1]
    const items = payload[1];
    if (!Array.isArray(items)) continue;

    for (const item of items) {
      if (!Array.isArray(item) || item.length < 2) continue;
      const id = typeof item[0] === "string" ? item[0] : "";
      const media = item[1];
      if (!id || !Array.isArray(media)) continue;

      const rawUrl = typeof media[0] === "string" ? media[0] : "";
      if (!rawUrl.startsWith("https://lh3.googleusercontent.com/pw/")) continue;

      const dedupeKey = stripSizeParams(rawUrl);
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const rawWidth = typeof media[1] === "number" ? media[1] : 1600;
      const rawHeight = typeof media[2] === "number" ? media[2] : 1200;
      const takenMs = typeof item[2] === "number" ? item[2] : null;
      const tzOffsetMs = typeof item[4] === "number" ? item[4] : null;

      photos.push(buildPhotoRecord(id, rawUrl, rawWidth, rawHeight, takenMs, tzOffsetMs));
    }
  }

  // Fallback title from og:title if payload metadata didn't provide one
  if (title === "Photo Gallery") {
    const ogTitle = extractMetaContent(html, "og:title");
    if (ogTitle) {
      const cleaned = ogTitle.split("·")[0]?.replace(/📸/g, "").trim();
      if (cleaned) title = cleaned;
    }
  }

  // Regex fallback if Google changes the AF_initDataCallback array shape
  if (photos.length === 0) {
    const urlMatches = html.matchAll(
      /https:\/\/lh3\.googleusercontent\.com\/pw\/[A-Za-z0-9_-]{30,}/g
    );
    let fallbackIndex = 0;
    for (const match of urlMatches) {
      const baseUrl = match[0];
      if (seen.has(baseUrl)) continue;
      seen.add(baseUrl);
      fallbackIndex++;
      photos.push(buildPhotoRecord(`photo-${fallbackIndex}`, baseUrl, 1600, 1200, null, null));
    }
  }

  // Sort newest first by default when timestamps exist
  photos.sort((a, b) => {
    const aTime = a.takenAt ? Date.parse(a.takenAt) : 0;
    const bTime = b.takenAt ? Date.parse(b.takenAt) : 0;
    return bTime - aTime;
  });

  let landscape = 0;
  let portrait = 0;
  let square = 0;
  const yearSet = new Set<number>();
  let minTakenMs = rangeStartMs;
  let maxTakenMs = rangeEndMs;

  for (const photo of photos) {
    if (photo.orientation === "landscape") landscape++;
    else if (photo.orientation === "portrait") portrait++;
    else square++;

    if (photo.year !== null) yearSet.add(photo.year);
    if (photo.takenAt) {
      const ms = Date.parse(photo.takenAt);
      if (Number.isFinite(ms)) {
        if (minTakenMs === null || ms < minTakenMs) minTakenMs = ms;
        if (maxTakenMs === null || ms > maxTakenMs) maxTakenMs = ms;
      }
    }
  }

  const years = Array.from(yearSet).sort((a, b) => b - a);
  if (!coverUrl && photos.length > 0) {
    coverUrl = photos[0].mediumUrl;
  }

  return {
    albumId,
    title,
    sourceUrl,
    resolvedUrl,
    coverUrl,
    dateRange: {
      start: minTakenMs !== null ? new Date(minTakenMs).toISOString() : null,
      end: maxTakenMs !== null ? new Date(maxTakenMs).toISOString() : null,
    },
    counts: {
      total: photos.length,
      landscape,
      portrait,
      square,
    },
    years,
    photos,
    fetchedAt: new Date(nowMs).toISOString(),
    cached: false,
  };
}

export async function fetchGalleryAlbum(
  rawAlbumUrl: string,
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch,
  bypassCache = false
): Promise<GalleryAlbumData> {
  const albumUrl = validateGalleryAlbumUrl(rawAlbumUrl) ?? DEFAULT_GALLERY_ALBUM_URL;
  const cache = caches.default;
  const cacheKey = new Request(
    `https://cache.remlaplabs.com/v1/gallery?album=${encodeURIComponent(albumUrl)}`
  );

  if (!bypassCache) {
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) {
      const cachedData = (await cachedResponse.json()) as GalleryAlbumData;
      return { ...cachedData, cached: true };
    }
  }

  const upstream = await fetchFn(albumUrl, {
    redirect: "follow",
    headers: {
      "User-Agent": GOOGLE_PHOTOS_USER_AGENT,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!upstream.ok) {
    throw new Error(`Google Photos album fetch failed with HTTP ${upstream.status}`);
  }

  const html = await upstream.text();
  const resolvedUrl = upstream.url || albumUrl;
  const payload = parseGooglePhotosAlbumHtml(html, albumUrl, resolvedUrl);

  if (payload.photos.length > 0) {
    ctx.waitUntil(
      cache.put(
        cacheKey,
        new Response(JSON.stringify(payload), {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": `public, max-age=${GALLERY_CACHE_TTL_SECONDS}`,
          },
        })
      )
    );
  }

  return payload;
}
