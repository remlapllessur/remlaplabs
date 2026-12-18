import type { EdgeTelemetry, GeoLocation } from "../types";

const DEFAULT_FALLBACK_LOCATION: Omit<GeoLocation, "source"> = {
  city: "Naperville",
  region: "Illinois",
  regionCode: "IL",
  country: "US",
  postalCode: "60540",
  latitude: 41.7508,
  longitude: -88.1535,
  timezone: "America/Chicago",
};

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function cleanString(value: unknown, maxLen = 80): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

/**
 * Extracts visitor geo-location from Cloudflare's `request.cf` object,
 * with optional query-string override support when a user switches cities.
 */
export function resolveLocation(request: Request, url: URL): GeoLocation {
  const cf = request.cf as Record<string, unknown> | undefined;

  const qLat = parseFiniteNumber(url.searchParams.get("lat"));
  const qLon = parseFiniteNumber(url.searchParams.get("lon"));
  const qCity = cleanString(url.searchParams.get("city"));
  const qRegion = cleanString(url.searchParams.get("region"));
  const qRegionCode = cleanString(url.searchParams.get("regionCode"), 12);
  const qCountry = cleanString(url.searchParams.get("country"), 8);
  const qTz = cleanString(url.searchParams.get("tz"), 64);

  if (
    qLat !== null &&
    qLon !== null &&
    qLat >= -90 &&
    qLat <= 90 &&
    qLon >= -180 &&
    qLon <= 180
  ) {
    return {
      city: qCity ?? "Custom Location",
      region: qRegion ?? "",
      regionCode: qRegionCode ?? "",
      country: qCountry ?? "US",
      postalCode: null,
      latitude: qLat,
      longitude: qLon,
      timezone: qTz ?? "UTC",
      source: "user-override",
    };
  }

  const cfLat = parseFiniteNumber(cf?.latitude);
  const cfLon = parseFiniteNumber(cf?.longitude);
  const cfCity = cleanString(cf?.city);
  const cfRegion = cleanString(cf?.region);
  const cfRegionCode = cleanString(cf?.regionCode, 12);
  const cfCountry = cleanString(cf?.country, 8);
  const cfPostal = cleanString(cf?.postalCode, 16);
  const cfTz = cleanString(cf?.timezone, 64);

  if (cfLat !== null && cfLon !== null && cfCity) {
    return {
      city: cfCity,
      region: cfRegion ?? "",
      regionCode: cfRegionCode ?? "",
      country: cfCountry ?? "US",
      postalCode: cfPostal,
      latitude: cfLat,
      longitude: cfLon,
      timezone: cfTz ?? "UTC",
      source: "cloudflare-edge",
    };
  }

  return {
    ...DEFAULT_FALLBACK_LOCATION,
    source: "local-fallback",
  };
}

/**
 * Builds the transparent edge telemetry payload from Cloudflare request metadata
 * and non-sensitive browser headers. Never stores or logs visitor IPs.
 */
export function buildEdgeTelemetry(request: Request, url: URL): EdgeTelemetry {
  const cf = request.cf as Record<string, unknown> | undefined;
  const location = resolveLocation(request, url);

  return {
    location,
    network: {
      colo: cleanString(cf?.colo, 12) ?? "LOCAL",
      httpProtocol: cleanString(cf?.httpProtocol, 24) ?? "HTTP/2",
      tlsVersion: cleanString(cf?.tlsVersion, 24) ?? "TLSv1.3",
      asn: parseFiniteNumber(cf?.asn),
      asOrganization: cleanString(cf?.asOrganization, 96),
    },
    headers: {
      acceptLanguage: cleanString(request.headers.get("accept-language"), 200),
      dnt: cleanString(request.headers.get("dnt"), 8),
      secGpc: cleanString(request.headers.get("sec-gpc"), 8),
      secChUa: cleanString(request.headers.get("sec-ch-ua"), 240),
      secChUaPlatform: cleanString(request.headers.get("sec-ch-ua-platform"), 64),
      secChUaMobile: cleanString(request.headers.get("sec-ch-ua-mobile"), 16),
      userAgent: cleanString(request.headers.get("user-agent"), 320),
    },
    serverTimeUtc: new Date().toISOString(),
  };
}
