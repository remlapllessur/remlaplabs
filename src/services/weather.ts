import type { DailyForecast, GeoLocation, WeatherData, WeatherIconKey } from "../types";

interface OpenMeteoResponse {
  timezone?: string;
  timezone_abbreviation?: string;
  current?: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
    is_day: number;
  };
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    sunrise: string[];
    sunset: string[];
    precipitation_probability_max: number[];
  };
}

export function describeWeatherCode(
  code: number,
  isDay: boolean
): { condition: string; icon: WeatherIconKey } {
  switch (code) {
    case 0:
      return { condition: isDay ? "Clear Sky" : "Clear Night", icon: isDay ? "clear-day" : "clear-night" };
    case 1:
      return { condition: "Mainly Clear", icon: isDay ? "partly-cloudy-day" : "partly-cloudy-night" };
    case 2:
      return { condition: "Partly Cloudy", icon: isDay ? "partly-cloudy-day" : "partly-cloudy-night" };
    case 3:
      return { condition: "Overcast", icon: "cloudy" };
    case 45:
    case 48:
      return { condition: "Foggy", icon: "fog" };
    case 51:
    case 53:
    case 55:
      return { condition: "Light Drizzle", icon: "drizzle" };
    case 56:
    case 57:
      return { condition: "Freezing Drizzle", icon: "drizzle" };
    case 61:
      return { condition: "Light Rain", icon: "rain" };
    case 63:
      return { condition: "Moderate Rain", icon: "rain" };
    case 65:
      return { condition: "Heavy Rain", icon: "rain" };
    case 66:
    case 67:
      return { condition: "Freezing Rain", icon: "rain" };
    case 71:
      return { condition: "Light Snow", icon: "snow" };
    case 73:
      return { condition: "Moderate Snow", icon: "snow" };
    case 75:
      return { condition: "Heavy Snow", icon: "snow" };
    case 77:
      return { condition: "Snow Grains", icon: "snow" };
    case 80:
    case 81:
    case 82:
      return { condition: "Rain Showers", icon: "rain" };
    case 85:
    case 86:
      return { condition: "Snow Showers", icon: "snow" };
    case 95:
      return { condition: "Thunderstorm", icon: "thunderstorm" };
    case 96:
    case 99:
      return { condition: "Severe Thunderstorm", icon: "thunderstorm" };
    default:
      return { condition: "Variable Conditions", icon: "cloudy" };
  }
}

export async function fetchWeatherForLocation(
  location: GeoLocation,
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<WeatherData> {
  const roundedLat = location.latitude.toFixed(2);
  const roundedLon = location.longitude.toFixed(2);
  const cacheKey = new Request(
    `https://cache.remlaplabs.internal/weather/v1/${roundedLat}/${roundedLon}`
  );
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    const cachedData = (await cached.json()) as WeatherData;
    return {
      ...cachedData,
      location: {
        ...cachedData.location,
        city: location.city,
        region: location.region,
      },
    };
  }

  const upstreamUrl = new URL("https://api.open-meteo.com/v1/forecast");
  upstreamUrl.searchParams.set("latitude", String(location.latitude));
  upstreamUrl.searchParams.set("longitude", String(location.longitude));
  upstreamUrl.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day"
  );
  upstreamUrl.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max"
  );
  upstreamUrl.searchParams.set("temperature_unit", "fahrenheit");
  upstreamUrl.searchParams.set("wind_speed_unit", "mph");
  upstreamUrl.searchParams.set("timezone", "auto");
  upstreamUrl.searchParams.set("forecast_days", "4");

  const response = await fetchFn(upstreamUrl.toString(), {
    headers: { "User-Agent": "RemlapLabs/2.0 (https://remlaplabs.com)" },
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo returned HTTP ${response.status}`);
  }

  const raw = (await response.json()) as OpenMeteoResponse;
  if (!raw.current || !raw.daily || raw.daily.time.length === 0) {
    throw new Error("Open-Meteo returned incomplete forecast payload");
  }

  const isDay = raw.current.is_day === 1;
  const currentDesc = describeWeatherCode(raw.current.weather_code, isDay);

  const forecast: DailyForecast[] = raw.daily.time.slice(0, 4).map((date, idx) => {
    const code = raw.daily!.weather_code[idx] ?? 0;
    const desc = describeWeatherCode(code, true);
    return {
      date,
      weatherCode: code,
      condition: desc.condition,
      icon: desc.icon,
      tempMaxF: Math.round(raw.daily!.temperature_2m_max[idx] ?? 0),
      tempMinF: Math.round(raw.daily!.temperature_2m_min[idx] ?? 0),
      precipProbability: Math.round(raw.daily!.precipitation_probability_max[idx] ?? 0),
    };
  });

  const payload: WeatherData = {
    location: {
      city: location.city,
      region: location.region,
      latitude: location.latitude,
      longitude: location.longitude,
      timezone: raw.timezone ?? location.timezone,
      timezoneAbbreviation: raw.timezone_abbreviation ?? "",
    },
    current: {
      temperatureF: Math.round(raw.current.temperature_2m),
      feelsLikeF: Math.round(raw.current.apparent_temperature),
      humidity: Math.round(raw.current.relative_humidity_2m),
      windMph: Math.round(raw.current.wind_speed_10m),
      weatherCode: raw.current.weather_code,
      condition: currentDesc.condition,
      icon: currentDesc.icon,
      isDay,
      observedAt: raw.current.time,
    },
    today: {
      tempMaxF: Math.round(raw.daily.temperature_2m_max[0] ?? 0),
      tempMinF: Math.round(raw.daily.temperature_2m_min[0] ?? 0),
      precipProbability: Math.round(raw.daily.precipitation_probability_max[0] ?? 0),
      sunrise: raw.daily.sunrise[0] ?? "",
      sunset: raw.daily.sunset[0] ?? "",
    },
    forecast,
    fetchedAt: new Date().toISOString(),
  };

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

  return payload;
}
