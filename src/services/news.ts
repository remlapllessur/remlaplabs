import { findNearestMarket } from "../markets";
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

const METRO_NEWS_QUERY: Record<string, { label: string; query: string }> = {
  chicago: { label: "Chicago Area", query: "Chicago Illinois" },
  "new-york": { label: "New York Area", query: "New York City" },
  "los-angeles": { label: "Los Angeles Area", query: "Los Angeles California" },
  "bay-area": { label: "SF Bay Area", query: "San Francisco Bay Area" },
  dallas: { label: "Dallas–Fort Worth", query: "Dallas Fort Worth Texas" },
  houston: { label: "Houston Area", query: "Houston Texas" },
  boston: { label: "Greater Boston", query: "Boston Massachusetts" },
  philadelphia: { label: "Philadelphia Area", query: "Philadelphia Pennsylvania" },
  washington: { label: "Washington, D.C. Area", query: "Washington DC" },
  miami: { label: "South Florida", query: "Miami South Florida" },
  atlanta: { label: "Atlanta Area", query: "Atlanta Georgia" },
  denver: { label: "Denver Area", query: "Denver Colorado" },
  phoenix: { label: "Phoenix Area", query: "Phoenix Arizona" },
  seattle: { label: "Seattle Area", query: "Seattle Washington" },
  minneapolis: { label: "Twin Cities", query: "Minneapolis St Paul Minnesota" },
  detroit: { label: "Detroit Area", query: "Detroit Michigan" },
  cleveland: { label: "Cleveland Area", query: "Cleveland Ohio" },
  cincinnati: { label: "Cincinnati Area", query: "Cincinnati Ohio" },
  pittsburgh: { label: "Pittsburgh Area", query: "Pittsburgh Pennsylvania" },
  baltimore: { label: "Baltimore Area", query: "Baltimore Maryland" },
  "tampa-bay": { label: "Tampa Bay Area", query: "Tampa Bay Florida" },
  charlotte: { label: "Charlotte Area", query: "Charlotte North Carolina" },
  nashville: { label: "Nashville Area", query: "Nashville Tennessee" },
  indianapolis: { label: "Indianapolis Area", query: "Indianapolis Indiana" },
  "kansas-city": { label: "Kansas City Area", query: "Kansas City" },
  "st-louis": { label: "St. Louis Area", query: "St Louis Missouri" },
  "new-orleans": { label: "New Orleans Area", query: "New Orleans Louisiana" },
  "las-vegas": { label: "Las Vegas Area", query: "Las Vegas Nevada" },
  milwaukee: { label: "Milwaukee Area", query: "Milwaukee Wisconsin" },
  "san-diego": { label: "San Diego Area", query: "San Diego California" },
  "salt-lake": { label: "Salt Lake City Area", query: "Salt Lake City Utah" },
  buffalo: { label: "Buffalo Area", query: "Buffalo New York" },
  toronto: { label: "Greater Toronto", query: "Toronto Ontario" },
  montreal: { label: "Greater Montreal", query: "Montreal Quebec" },
  vancouver: { label: "Metro Vancouver", query: "Vancouver British Columbia" },
  "san-antonio": { label: "San Antonio / Austin", query: "San Antonio Austin Texas" },
  portland: { label: "Portland Area", query: "Portland Oregon" },
  jacksonville: { label: "Jacksonville Area", query: "Jacksonville Florida" },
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
      signal: AbortSignal.timeout(3500),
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
  requestedScope: "auto" | "city" | "metro" = "auto",
  fetchFn: typeof fetch = fetch
): Promise<NewsData> {
  const cityLabel =
    [location.city, location.region || location.regionCode].filter(Boolean).join(", ") ||
    "United States";

  const nearest = findNearestMarket(location.latitude, location.longitude);
  const metroInfo = nearest.distanceMiles <= 50 ? METRO_NEWS_QUERY[nearest.market.id] ?? null : null;
  const isDistinctSuburb =
    metroInfo !== null &&
    !metroInfo.label.toLowerCase().includes(location.city.toLowerCase());

  // When location is only an approximate ISP IP estimate in a suburb, default to metro-area news
  // so 5-mile ISP hub drift (e.g. Downers Grove vs Naperville) doesn't show the wrong suburb's news.
  let scope: "city" | "metro" = "city";
  if (requestedScope === "metro" && metroInfo) {
    scope = "metro";
  } else if (requestedScope === "city") {
    scope = "city";
  } else if (location.source === "cloudflare-edge" && isDistinctSuburb) {
    scope = "metro";
  }

  const activeLabel = scope === "metro" && metroInfo ? metroInfo.label : cityLabel;
  const activeQuery =
    scope === "metro" && metroInfo
      ? metroInfo.query
      : [location.city, location.region || location.regionCode].filter(Boolean).join(" ") || cityLabel;

  const cacheSlug = encodeURIComponent(`${scope}:${activeLabel.toLowerCase()}`);
  const cacheKey = new Request(`https://cache.remlaplabs.internal/news/v3/${cacheSlug}`);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    const cachedData = (await cached.json()) as NewsData;
    return {
      ...cachedData,
      cityLabel,
      metroLabel: isDistinctSuburb && metroInfo ? metroInfo.label : null,
    };
  }

  const encodedPrimary = encodeURIComponent(activeQuery);
  const encodedSecondary = encodeURIComponent(
    scope === "metro" && metroInfo ? `${metroInfo.label} local news` : `${location.city || activeQuery} news`
  );

  // Fast path: Bing News RSS responds in ~300ms from Cloudflare edge
  const [bingPrimary, bingSecondary] = await Promise.all([
    fetchRssSafe(
      `https://www.bing.com/news/search?q=${encodedPrimary}&format=rss`,
      activeLabel,
      fetchFn
    ),
    fetchRssSafe(
      `https://www.bing.com/news/search?q=${encodedSecondary}&format=rss`,
      activeLabel,
      fetchFn
    ),
  ]);

  const items: NewsItem[] = [];
  mergeUniqueItems(items, bingPrimary, 5);
  mergeUniqueItems(items, bingSecondary, 5);

  // Only fall back to regional or Google RSS if Bing yielded fewer than 5 items
  if (items.length < 5 && location.region) {
    const regionQuery = encodeURIComponent(`${location.region} local news`);
    const regionItems = await fetchRssSafe(
      `https://www.bing.com/news/search?q=${regionQuery}&format=rss`,
      activeLabel,
      fetchFn
    );
    mergeUniqueItems(items, regionItems, 5);
  }

  if (items.length < 5) {
    const googleItems = await fetchRssSafe(
      `https://news.google.com/rss/search?q=${encodedPrimary}&hl=en-US&gl=US&ceid=US:en`,
      activeLabel,
      fetchFn
    );
    mergeUniqueItems(items, googleItems, 5);
  }

  const payload: NewsData = {
    locationLabel: activeLabel,
    scope,
    cityLabel,
    metroLabel: isDistinctSuburb && metroInfo ? metroInfo.label : null,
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
