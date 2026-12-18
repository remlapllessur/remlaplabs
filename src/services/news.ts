import type { GeoLocation, NewsData, NewsItem } from "../types";

const ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

const RSS_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (match) => ENTITY_MAP[match] ?? match)
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tagName: string): string | null {
  const escaped = tagName.replace(":", "\\:");
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i");
  const match = regex.exec(block);
  return match ? decodeXmlEntities(match[1]) : null;
}

function normalizeArticleLink(rawLink: string): string | null {
  const trimmed = rawLink.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    // Unwrap Bing News RSS click-tracker redirect URLs to link directly to the publisher
    if (
      parsed.hostname.endsWith("bing.com") &&
      parsed.pathname.includes("apiclick")
    ) {
      const target = parsed.searchParams.get("url");
      if (target && (target.startsWith("https://") || target.startsWith("http://"))) {
        return target;
      }
    }
    if (parsed.protocol === "http:" && parsed.hostname.endsWith("bing.com")) {
      parsed.protocol = "https:";
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function isPlaceNameStub(title: string, locationLabel: string): boolean {
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const normLoc = locationLabel.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!normTitle || normTitle.length < 18) return true;
  if (normTitle === normLoc) return true;
  if (normTitle.startsWith(normLoc) && normTitle.length <= normLoc.length + 22) {
    return true;
  }
  return false;
}

export function parseRssItems(xml: string, limit = 5, locationLabel = ""): NewsItem[] {
  const items: NewsItem[] = [];
  const seenTitles = new Set<string>();
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;

  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const rawTitle = extractTag(block, "title");
    const rawLink = extractTag(block, "link");
    const pubDate = extractTag(block, "pubDate");
    const explicitSource =
      extractTag(block, "News:Source") ?? extractTag(block, "source");

    if (!rawTitle || !rawLink) continue;
    const link = normalizeArticleLink(rawLink);
    if (!link) continue;

    let cleanTitle = rawTitle;
    let source = explicitSource?.replace(/\s+on MSN$/i, "").trim() || "Local News";

    const sepIdx = rawTitle.lastIndexOf(" - ");
    if (sepIdx > 6) {
      const suffix = rawTitle.slice(sepIdx + 3).trim();
      if (suffix.length > 1 && suffix.length <= 60) {
        cleanTitle = rawTitle.slice(0, sepIdx).trim();
        if (!explicitSource) {
          source = suffix;
        }
      }
    }

    if (locationLabel && isPlaceNameStub(cleanTitle, locationLabel)) continue;

    const dedupeKey = cleanTitle.toLowerCase();
    if (seenTitles.has(dedupeKey)) continue;
    seenTitles.add(dedupeKey);

    let publishedAt: string | null = null;
    if (pubDate) {
      const parsed = Date.parse(pubDate);
      if (Number.isFinite(parsed)) {
        publishedAt = new Date(parsed).toISOString();
      }
    }

    items.push({
      title: cleanTitle,
      source,
      link,
      publishedAt,
    });
  }

  return items;
}

async function fetchRssSafe(
  url: string,
  locationLabel: string,
  fetchFn: typeof fetch
): Promise<NewsItem[]> {
  try {
    const res = await fetchFn(url, {
      headers: {
        "User-Agent": RSS_USER_AGENT,
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml, 8, locationLabel);
  } catch {
    return [];
  }
}

function mergeUniqueItems(target: NewsItem[], incoming: NewsItem[], limit = 5): void {
  const seen = new Set(target.map((i) => i.title.toLowerCase()));
  for (const item of incoming) {
    if (target.length >= limit) break;
    const key = item.title.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      target.push(item);
    }
  }
}

export async function fetchLocalNews(
  location: GeoLocation,
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<NewsData> {
  const labelParts = [location.city, location.region || location.regionCode].filter(Boolean);
  const locationLabel = labelParts.join(", ") || "United States";
  const cacheSlug = encodeURIComponent(locationLabel.toLowerCase());
  const cacheKey = new Request(`https://cache.remlaplabs.internal/news/v2/${cacheSlug}`);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    return (await cached.json()) as NewsData;
  }

  const cityRegionQuery = encodeURIComponent(
    [location.city, location.region || location.regionCode].filter(Boolean).join(" ")
  );
  const cityOnlyQuery = encodeURIComponent(location.city || locationLabel);

  // Query Bing News RSS (fast and reliable from Cloudflare edge) and Google News Search RSS in parallel
  const [bingCityRegion, bingCityOnly, googleSearch] = await Promise.all([
    fetchRssSafe(
      `https://www.bing.com/news/search?q=${cityRegionQuery}&format=rss`,
      locationLabel,
      fetchFn
    ),
    fetchRssSafe(
      `https://www.bing.com/news/search?q=${cityOnlyQuery}+news&format=rss`,
      locationLabel,
      fetchFn
    ),
    fetchRssSafe(
      `https://news.google.com/rss/search?q=${cityRegionQuery}&hl=en-US&gl=US&ceid=US:en`,
      locationLabel,
      fetchFn
    ),
  ]);

  const items: NewsItem[] = [];
  mergeUniqueItems(items, bingCityRegion, 5);
  mergeUniqueItems(items, bingCityOnly, 5);
  mergeUniqueItems(items, googleSearch, 5);

  if (items.length < 5 && location.region) {
    const regionQuery = encodeURIComponent(`${location.region} local news`);
    const regionItems = await fetchRssSafe(
      `https://www.bing.com/news/search?q=${regionQuery}&format=rss`,
      locationLabel,
      fetchFn
    );
    mergeUniqueItems(items, regionItems, 5);
  }

  const payload: NewsData = {
    locationLabel,
    items: items.slice(0, 5),
    fetchedAt: new Date().toISOString(),
  };

  if (payload.items.length > 0) {
    ctx.waitUntil(
      cache.put(
        cacheKey,
        new Response(JSON.stringify(payload), {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=600",
          },
        })
      )
    );
  }

  return payload;
}
