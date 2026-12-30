export interface GeoLocation {
  city: string;
  region: string;
  regionCode: string;
  country: string;
  postalCode: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
  source: "cloudflare-edge" | "user-override" | "local-fallback";
}

export interface EdgeTelemetry {
  location: GeoLocation;
  network: {
    colo: string;
    httpProtocol: string;
    tlsVersion: string;
    asn: number | null;
    asOrganization: string | null;
  };
  headers: {
    acceptLanguage: string | null;
    dnt: string | null;
    secGpc: string | null;
    secChUa: string | null;
    secChUaPlatform: string | null;
    secChUaMobile: string | null;
    userAgent: string | null;
  };
  serverTimeUtc: string;
}

export interface DailyForecast {
  date: string;
  weatherCode: number;
  condition: string;
  icon: WeatherIconKey;
  tempMaxF: number;
  tempMinF: number;
  precipProbability: number;
}

export type WeatherIconKey =
  | "clear-day"
  | "clear-night"
  | "partly-cloudy-day"
  | "partly-cloudy-night"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "thunderstorm";

export interface WeatherData {
  location: {
    city: string;
    region: string;
    latitude: number;
    longitude: number;
    timezone: string;
    timezoneAbbreviation: string;
  };
  current: {
    temperatureF: number;
    feelsLikeF: number;
    humidity: number;
    windMph: number;
    weatherCode: number;
    condition: string;
    icon: WeatherIconKey;
    isDay: boolean;
    observedAt: string;
  };
  today: {
    tempMaxF: number;
    tempMinF: number;
    precipProbability: number;
    sunrise: string;
    sunset: string;
  };
  forecast: DailyForecast[];
  fetchedAt: string;
}

export type LeagueId = "NFL" | "NBA" | "MLB" | "NHL";

export interface TeamConfig {
  league: LeagueId;
  sportPath: string;
  leaguePath: string;
  abbr: string;
  name: string;
  color: string;
}

export interface SportsMarket {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  teams: TeamConfig[];
}

export interface GameSummary {
  matchup: string;
  date: string;
  statusDetail: string;
  isLive: boolean;
  isHome: boolean;
  teamAbbr: string;
  teamScore: string | null;
  opponentAbbr: string;
  opponentName: string;
  opponentScore: string | null;
  outcome: "W" | "L" | "T" | "LIVE" | "UPCOMING";
}

export interface TeamResult {
  league: LeagueId;
  teamName: string;
  abbr: string;
  color: string;
  logo: string | null;
  record: string | null;
  seasonState: "in-season" | "offseason";
  latestGame: GameSummary | null;
  nextGame: {
    matchup: string;
    opponentAbbr: string;
    date: string;
    statusDetail: string;
  } | null;
}

export interface SportsData {
  market: {
    id: string;
    name: string;
    distanceMiles: number;
  };
  teams: TeamResult[];
  fetchedAt: string;
}

export interface NewsItem {
  title: string;
  source: string;
  link: string;
  publishedAt: string | null;
}

export interface NewsData {
  locationLabel: string;
  scope: "city" | "metro";
  cityLabel: string;
  metroLabel: string | null;
  items: NewsItem[];
  fetchedAt: string;
}

export interface GeocodeResult {
  name: string;
  region: string;
  regionCode: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface RadioStation {
  id: string;
  name: string;
  streamUrl: string;
  homepage: string | null;
  favicon: string | null;
  country: string;
  countryCode: string;
  state: string;
  language: string;
  tags: string[];
  codec: string;
  bitrate: number;
  hls: boolean;
  isHttps: boolean;
  votes: number;
  clickCount: number;
  latitude: number | null;
  longitude: number | null;
  distanceMiles: number | null;
}

export interface RadioSearchResponse {
  stations: RadioStation[];
  query: string;
  mode: "local" | "search" | "top" | "trending" | "tag";
  locationLabel?: string;
  fetchedAt: string;
}

export interface RadioNowPlaying {
  supported: boolean;
  streamTitle: string | null;
  artist: string | null;
  track: string | null;
  stationName: string | null;
  genre: string | null;
  bitrate: number | null;
  contentType: string | null;
  fetchedAt: string;
}

export interface RadioResolveResult {
  url: string;
  streamUrl: string;
  name: string | null;
  genre: string | null;
  bitrate: number | null;
  contentType: string | null;
  hls: boolean;
  isHttps: boolean;
}

export interface RadioCountry {
  code: string;
  name: string;
  stationCount: number;
}

export interface IptvChannel {
  id: string;
  name: string;
  streamUrl: string;
  logo: string | null;
  category: string;
  resolution: string | null;
  country: string;
  isHttps: boolean;
  plutoId?: string | null;
  onNowTitle?: string | null;
  onNowDesc?: string | null;
}

export interface IptvDirectoryResponse {
  channels: IptvChannel[];
  category: string;
  query: string;
  total: number;
  fetchedAt: string;
}

export interface PlutoTimelineItem {
  title: string;
  episodeTitle: string | null;
  description: string;
  startMs: number;
  endMs: number;
}

export interface PlutoGuideChannel {
  plutoId: string;
  number: number;
  name: string;
  category: string;
  summary: string;
  logo: string | null;
  timelines: PlutoTimelineItem[];
}

export interface PlutoGuideResponse {
  channels: PlutoGuideChannel[];
  fetchedAt: string;
}

export interface IptvVerifyResult {
  ok: boolean;
  isHls: boolean;
  status: number;
  contentType: string | null;
  reason?: string;
}

export type GalleryOrientation = "landscape" | "portrait" | "square";

export interface GalleryPhoto {
  id: string;
  baseUrl: string;
  thumbUrl: string;
  mediumUrl: string;
  fullUrl: string;
  downloadUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
  orientation: GalleryOrientation;
  takenAt: string | null;
  year: number | null;
}

export interface GalleryAlbumData {
  albumId: string | null;
  title: string;
  sourceUrl: string;
  resolvedUrl: string;
  coverUrl: string | null;
  dateRange: {
    start: string | null;
    end: string | null;
  };
  counts: {
    total: number;
    landscape: number;
    portrait: number;
    square: number;
  };
  years: number[];
  photos: GalleryPhoto[];
  fetchedAt: string;
  cached: boolean;
}



