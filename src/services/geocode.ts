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
