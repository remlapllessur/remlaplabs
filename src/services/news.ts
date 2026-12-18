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
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = regex.exec(block);
  return match ? decodeXmlEntities(match[1]) : null;
}

export function parseRssItems(xml: string, limit = 5): NewsItem[] {
  const items: NewsItem[] = [];
  const seenTitles = new Set<string>();
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;

  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const rawTitle = extractTag(block, "title");
    const link = extractTag(block, "link");
    const pubDate = extractTag(block, "pubDate");
    const explicitSource = extractTag(block, "source");

    if (!rawTitle || !link || !link.startsWith("https://")) continue;

    let cleanTitle = rawTitle;
    let source = explicitSource ?? "Local News";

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

async function fetchRssFeed(url: string, fetchFn: typeof fetch): Promise<NewsItem[]> {
  const res = await fetchFn(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; RemlapLabs/2.0; +https://remlaplabs.com)",
      Accept: "application/rss+xml, application/xml, text/xml",
    },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  return parseRssItems(xml, 5);
}

export async function fetchLocalNews(
  location: GeoLocation,
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<NewsData> {
  const labelParts = [location.city, location.region || location.regionCode].filter(Boolean);
  const locationLabel = labelParts.join(", ") || "United States";
  const cacheSlug = encodeURIComponent(locationLabel.toLowerCase());
  const cacheKey = new Request(`https://cache.remlaplabs.internal/news/v1/${cacheSlug}`);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    return (await cached.json()) as NewsData;
  }

  const geoQuery = encodeURIComponent(locationLabel);
  const geoUrl = `https://news.google.com/rss/headlines/section/geo/${geoQuery}?hl=en-US&gl=US&ceid=US:en`;
  let items = await fetchRssFeed(geoUrl, fetchFn);

  if (items.length < 5) {
    const searchQuery = encodeURIComponent(`${locationLabel} local news`);
    const searchUrl = `https://news.google.com/rss/search?q=${searchQuery}&hl=en-US&gl=US&ceid=US:en`;
    const searchItems = await fetchRssFeed(searchUrl, fetchFn);
    const seen = new Set(items.map((i) => i.title.toLowerCase()));
    for (const item of searchItems) {
      if (items.length >= 5) break;
      if (!seen.has(item.title.toLowerCase())) {
        seen.add(item.title.toLowerCase());
        items.push(item);
      }
    }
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
