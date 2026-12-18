import type { GeocodeResult } from "../types";

interface OpenMeteoGeocodeResponse {
  results?: Array<{
    name: string;
    admin1?: string;
    country_code?: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }>;
}

interface NominatimReverseResponse {
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    hamlet?: string;
    suburb?: string;
    county?: string;
    state?: string;
    "ISO3166-2-lvl4"?: string;
    country_code?: string;
  };
}

export async function searchCities(
  query: string,
  fetchFn: typeof fetch = fetch
): Promise<GeocodeResult[]> {
  const cleaned = query.trim().slice(0, 80);
  if (cleaned.length < 2) return [];

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", cleaned);
  url.searchParams.set("count", "6");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const res = await fetchFn(url.toString(), {
    headers: { "User-Agent": "RemlapLabs/2.0 (https://remlaplabs.com)" },
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) {
    throw new Error(`Geocoding service returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as OpenMeteoGeocodeResponse;
  return (data.results ?? []).map((item) => ({
    name: item.name,
    region: item.admin1 ?? "",
    regionCode: item.country_code ?? "",
    country: item.country_code ?? "",
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone ?? "UTC",
  }));
}

export async function reverseGeocode(
  latitude: number,
  longitude: number,
  fetchFn: typeof fetch = fetch
): Promise<GeocodeResult | null> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", latitude.toFixed(4));
  url.searchParams.set("lon", longitude.toFixed(4));
  url.searchParams.set("zoom", "10");

  const res = await fetchFn(url.toString(), {
    headers: {
      "User-Agent": "RemlapLabs/2.0 (hello@remlaplabs.com; https://remlaplabs.com)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) return null;

  const data = (await res.json()) as NominatimReverseResponse;
  const addr = data.address;
  if (!addr) return null;

  const city =
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.hamlet ||
    addr.suburb ||
    addr.county ||
    "Current Location";

  const iso4 = addr["ISO3166-2-lvl4"] ?? "";
  const regionCode = iso4.includes("-") ? iso4.split("-")[1] : "";

  return {
    name: city,
    region: addr.state ?? "",
    regionCode,
    country: (addr.country_code ?? "US").toUpperCase(),
    latitude,
    longitude,
    timezone: "UTC",
  };
}
