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

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "over", "after",
  "before", "about", "amid", "says", "said", "will", "were", "have", "has", "had",
  "are", "was", "been", "being", "their", "they", "them", "what", "when", "where",
  "which", "while", "who", "whom", "whose", "why", "how", "more", "most", "some",
  "than", "then", "there", "here", "just", "now", "new", "news", "area", "local",
  "city", "county", "state", "update", "updates", "report", "reports", "live",
  "today", "week", "year", "years", "month", "days", "day", "time", "could",
  "would", "should", "near", "around", "under", "between", "through", "during",
  "still", "back", "down", "out", "off", "all", "not", "but", "you", "your", "our",
]);

const FRESH_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const FUTURE_SKEW_MS = 12 * 60 * 60 * 1000; // ignore dates > 12h in the future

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

function isLowValueListing(title: string): boolean {
  return /\bobituar(y|ies)\b/i.test(title) || /\bfuneral home\b/i.test(title);
}

function canonicalizeLink(link: string): string {
  try {
    const u = new URL(link);
    return `${u.hostname.replace(/^www\./, "").toLowerCase()}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return link.toLowerCase();
  }
}

function extractHeadlineTokens(title: string, locationTokens: Set<string>): Set<string> {
  const words = title
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/);

  const tokens = new Set<string>();
  for (const w of words) {
    if (w.length < 3) continue;
    if (STOP_WORDS.has(w) || locationTokens.has(w)) continue;
    tokens.add(w);
  }
  return tokens;
}

function isNearDuplicateHeadline(a: Set<string>, b: Set<string>): boolean {
  if (a.size < 3 || b.size < 3) return false;
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared++;
  }
  if (shared < 3) return false;
  const overlap = shared / Math.min(a.size, b.size);
  return overlap >= 0.48;
}

export function parseRssItems(xml: string, limit = 25, locationLabel = ""): NewsItem[] {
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
    if (isLowValueListing(cleanTitle)) continue;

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

export function rankAndDedupeNewsItems(
  candidates: NewsItem[],
  options: {
    limit?: number;
    locationLabel?: string;
    nowMs?: number;
  } = {}
): NewsItem[] {
  const limit = options.limit ?? 5;
  const nowMs = options.nowMs ?? Date.now();
  const locationTokens = new Set(
    (options.locationLabel ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );

  type ScoredItem = {
    item: NewsItem;
    ts: number | null;
    tokens: Set<string>;
    canonicalLink: string;
  };

  const freshTier: ScoredItem[] = [];
  const recentTier: ScoredItem[] = [];
  const fallbackTier: ScoredItem[] = [];

  for (const item of candidates) {
    if (isLowValueListing(item.title)) continue;
    const parsedTs = item.publishedAt ? Date.parse(item.publishedAt) : NaN;
    const hasValidTs = Number.isFinite(parsedTs) && parsedTs <= nowMs + FUTURE_SKEW_MS;
    const ts = hasValidTs ? parsedTs : null;
    const entry: ScoredItem = {
      item,
      ts,
      tokens: extractHeadlineTokens(item.title, locationTokens),
      canonicalLink: canonicalizeLink(item.link),
    };

    if (ts !== null) {
      const ageMs = Math.max(0, nowMs - ts);
      if (ageMs <= FRESH_WINDOW_MS) {
        freshTier.push(entry);
      } else if (ageMs <= RECENT_WINDOW_MS) {
        recentTier.push(entry);
      } else {
        fallbackTier.push(entry);
      }
    } else {
      fallbackTier.push(entry);
    }
  }

  const byNewestDesc = (a: ScoredItem, b: ScoredItem) => {
    if (a.ts !== null && b.ts !== null) return b.ts - a.ts;
    if (a.ts !== null) return -1;
    if (b.ts !== null) return 1;
    return 0;
  };

  freshTier.sort(byNewestDesc);
  recentTier.sort(byNewestDesc);
  fallbackTier.sort(byNewestDesc);

  const selected: ScoredItem[] = [];
  const deferredForSourceCap: ScoredItem[] = [];
  const seenTitles = new Set<string>();
  const seenLinks = new Set<string>();
  const sourceCounts = new Map<string, number>();

  const tryAdd = (entry: ScoredItem, enforceSourceCap: boolean): boolean => {
    const titleKey = entry.item.title.toLowerCase();
    if (seenTitles.has(titleKey) || seenLinks.has(entry.canonicalLink)) {
      return false;
    }
    for (const existing of selected) {
      if (isNearDuplicateHeadline(entry.tokens, existing.tokens)) {
        return false;
      }
    }

    const sourceKey = entry.item.source.toLowerCase();
    const count = sourceCounts.get(sourceKey) ?? 0;
    if (enforceSourceCap && count >= 2) {
      deferredForSourceCap.push(entry);
      return false;
    }

    seenTitles.add(titleKey);
    seenLinks.add(entry.canonicalLink);
    sourceCounts.set(sourceKey, count + 1);
    selected.push(entry);
    return true;
  };

  for (const tier of [freshTier, recentTier, fallbackTier]) {
    for (const entry of tier) {
      if (selected.length >= limit) break;
      tryAdd(entry, true);
    }
    if (selected.length >= limit) break;
  }

  // If source diversity cap left us short of `limit`, backfill from deferred unique items
  if (selected.length < limit) {
    for (const entry of deferredForSourceCap) {
      if (selected.length >= limit) break;
      tryAdd(entry, false);
    }
  }

  return selected.map((s) => s.item);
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
    return parseRssItems(xml, 25, locationLabel);
  } catch {
    return [];
  }
}

export async function fetchLocalNews(
  location: GeoLocation,
  ctx: ExecutionContext,
  requestedScope: "auto" | "city" | "metro" = "auto",
  fetchFn: typeof fetch = fetch,
  bypassCache = false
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
  const geoSectionQuery =
    scope === "metro" && metroInfo ? metroInfo.query : cityLabel;

  const cacheSlug = encodeURIComponent(`${scope}:${activeLabel.toLowerCase()}`);
  const cacheKey = new Request(`https://cache.remlaplabs.internal/news/v4/${cacheSlug}`);
  const cache = caches.default;

  if (!bypassCache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const cachedData = (await cached.json()) as NewsData;
      return {
        ...cachedData,
        cityLabel,
        metroLabel: isDistinctSuburb && metroInfo ? metroInfo.label : null,
      };
    }
  }

  const nowMs = Date.now();
  const encodedGeo = encodeURIComponent(geoSectionQuery);
  const encodedRecentSearch = encodeURIComponent(`${activeQuery} when:3d`);
  const encodedBingQuery = encodeURIComponent(activeQuery);
  const bingPast24hFilter = encodeURIComponent('interval="7"');

  // Fetch fresh local headlines in parallel from Google News Geo, Google News 3-day search,
  // and Bing News past-24h RSS so stale evergreen stories never dominate the front page.
  const [googleGeoItems, googleRecentItems, bingRecentItems] = await Promise.all([
    fetchRssSafe(
      `https://news.google.com/rss/headlines/section/geo/${encodedGeo}?hl=en-US&gl=US&ceid=US:en`,
      activeLabel,
      fetchFn
    ),
    fetchRssSafe(
      `https://news.google.com/rss/search?q=${encodedRecentSearch}&hl=en-US&gl=US&ceid=US:en`,
      activeLabel,
      fetchFn
    ),
    fetchRssSafe(
      `https://www.bing.com/news/search?q=${encodedBingQuery}&qft=${bingPast24hFilter}&format=rss`,
      activeLabel,
      fetchFn
    ),
  ]);

  const pool: NewsItem[] = [...googleGeoItems, ...googleRecentItems, ...bingRecentItems];
  let ranked = rankAndDedupeNewsItems(pool, { limit: 5, locationLabel: activeLabel, nowMs });

  // Count how many ranked items are genuinely recent (<= 7 days)
  const countRecent = (list: NewsItem[]) =>
    list.filter((it) => {
      if (!it.publishedAt) return false;
      const ts = Date.parse(it.publishedAt);
      return Number.isFinite(ts) && nowMs - ts <= RECENT_WINDOW_MS;
    }).length;

  // Fallback to a 7-day search or regional local news if primary fresh feeds yielded < 5 recent stories
  if (ranked.length < 5 || (pool.some((i) => i.publishedAt !== null) && countRecent(ranked) < 5)) {
    const fallbackPromises: Promise<NewsItem[]>[] = [
      fetchRssSafe(
        `https://news.google.com/rss/search?q=${encodeURIComponent(`${activeQuery} when:7d`)}&hl=en-US&gl=US&ceid=US:en`,
        activeLabel,
        fetchFn
      ),
    ];
    if (location.region) {
      fallbackPromises.push(
        fetchRssSafe(
          `https://news.google.com/rss/search?q=${encodeURIComponent(`${location.region} local news when:3d`)}&hl=en-US&gl=US&ceid=US:en`,
          activeLabel,
          fetchFn
        )
      );
    }
    const fallbackResults = await Promise.all(fallbackPromises);
    for (const batch of fallbackResults) {
      pool.push(...batch);
    }
    ranked = rankAndDedupeNewsItems(pool, { limit: 5, locationLabel: activeLabel, nowMs });
  }

  const payload: NewsData = {
    locationLabel: activeLabel,
    scope,
    cityLabel,
    metroLabel: isDistinctSuburb && metroInfo ? metroInfo.label : null,
    items: ranked.slice(0, 5),
    fetchedAt: new Date(nowMs).toISOString(),
  };

  if (payload.items.length > 0) {
    ctx.waitUntil(
      cache.put(
        cacheKey,
        new Response(JSON.stringify(payload), {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=300",
          },
        })
      )
    );
  }

  return payload;
}
