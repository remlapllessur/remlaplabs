import { createExecutionContext, SELF, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { findNearestMarket } from "../src/markets";
import { fetchLocalNews, parseRssItems } from "../src/services/news";
import { fetchSportsForLocation } from "../src/services/sports";
import { describeWeatherCode, fetchWeatherForLocation } from "../src/services/weather";
import type { GeoLocation } from "../src/types";

describe("Remlap Labs Worker", () => {
  it("serves index.html with security headers", async () => {
    const res = await SELF.fetch("https://remlaplabs.com/");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    const html = await res.text();
    expect(html).toContain("Remlap Labs");
    expect(html).toContain("Local Time &amp; Weather");
    expect(html).toContain("Local Sports Results");
    expect(html).toContain("Top 5 Local News Stories");
    expect(html).toContain("User Data That Can Be Gathered");
    expect(html).toContain("Live Behavior Tracking");
  });

  it("responds to /api/health", async () => {
    const res = await SELF.fetch("https://remlaplabs.com/api/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; service: string };
    expect(body.ok).toBe(true);
    expect(body.service).toBe("remlaplabs");
  });

  it("echoes non-sensitive telemetry headers on /api/telemetry", async () => {
    const res = await SELF.fetch("https://remlaplabs.com/api/telemetry", {
      headers: {
        "Accept-Language": "en-US,en;q=0.9",
        "Sec-GPC": "1",
        DNT: "1",
      },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      location: GeoLocation;
      headers: { acceptLanguage: string | null; secGpc: string | null; dnt: string | null };
    };
    expect(body.location.city).toBeTruthy();
    expect(body.headers.acceptLanguage).toBe("en-US,en;q=0.9");
    expect(body.headers.secGpc).toBe("1");
    expect(body.headers.dnt).toBe("1");
  });

  it("rejects non-GET API methods and unknown API routes", async () => {
    const badMethod = await SELF.fetch("https://remlaplabs.com/api/weather", {
      method: "POST",
    });
    expect(badMethod.status).toBe(405);

    const missing = await SELF.fetch("https://remlaplabs.com/api/does-not-exist");
    expect(missing.status).toBe(404);
  });

  it("resolves nearest Big 4 pro sports market accurately", () => {
    const naperville = findNearestMarket(41.7508, -88.1535);
    expect(naperville.market.id).toBe("chicago");
    expect(naperville.distanceMiles).toBeLessThan(35);

    const denver = findNearestMarket(39.7392, -104.9903);
    expect(denver.market.id).toBe("denver");
    expect(denver.distanceMiles).toBe(0);
  });

  it("serves projects page with active domains and excludes hereitestify", async () => {
    const res = await SELF.fetch("https://remlaplabs.com/projects");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("napervillenugget.com");
    expect(html).toContain("ogden59.napervillenugget.com");
    expect(html).toContain("djiceyslidesgroove.napervillenugget.com");
    expect(html).toContain("multimodaltrack.com");
    expect(html).toContain("kingstonexpress.multimodaltrack.com");
    expect(html.toLowerCase()).not.toContain("hereitestify");
  });

  it("validates /api/reverse-geocode coordinates", async () => {
    const bad = await SELF.fetch("https://remlaplabs.com/api/reverse-geocode?lat=abc&lon=10");
    expect(bad.status).toBe(400);
  });

  it("parses and deduplicates Top 5 local news items from Bing and Google RSS XML", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:News="https://www.bing.com/news"><channel>
        <item><title>Naperville, Illinois</title><link>https://example.com/stub</link></item>
        <item><title>Story One &amp; Major Local Update</title><link>http://www.bing.com/news/apiclick.aspx?url=https%3A%2F%2Flocalpaper.com%2Farticle-1</link><pubDate>Thu, 17 Dec 2026 18:00:00 GMT</pubDate><News:Source>ABC7 Chicago on MSN</News:Source></item>
        <item><title>Story One &amp; Major Local Update - Duplicate</title><link>https://example.com/1b</link></item>
        <item><title>Story Two Covering City Council Vote - Daily Herald</title><link>https://example.com/2</link></item>
        <item><title>Story Three Covering Local Transit - City Desk</title><link>https://example.com/3</link></item>
        <item><title>Story Four Covering Community Event - Patch</title><link>https://example.com/4</link></item>
        <item><title>Story Five Covering Winter Weather - Tribune</title><link>https://example.com/5</link></item>
        <item><title>Story Six Should Be Omitted From List - Tribune</title><link>https://example.com/6</link></item>
      </channel></rss>`;
    const items = parseRssItems(xml, 5, "Naperville, Illinois");
    expect(items).toHaveLength(5);
    expect(items[0].title).toBe("Story One & Major Local Update");
    expect(items[0].source).toBe("ABC7 Chicago");
    expect(items[0].link).toBe("https://localpaper.com/article-1");
    expect(items[4].title).toBe("Story Five Covering Winter Weather");
  });

  it("uses metro news for IP-estimated suburbs and city news for user-chosen cities", async () => {
    const mockRss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>
      <item><title>Regional Headline One For Chicagoland Readers</title><link>https://example.com/a1</link><source>WGN-TV</source></item>
      <item><title>Regional Headline Two For Chicagoland Readers</title><link>https://example.com/a2</link><source>ABC7</source></item>
      <item><title>Regional Headline Three For Chicagoland Readers</title><link>https://example.com/a3</link><source>CBS News</source></item>
      <item><title>Regional Headline Four For Chicagoland Readers</title><link>https://example.com/a4</link><source>NBC 5</source></item>
      <item><title>Regional Headline Five For Chicagoland Readers</title><link>https://example.com/a5</link><source>Tribune</source></item>
    </channel></rss>`;
    const mockFetch: typeof fetch = async () =>
      new Response(mockRss, { headers: { "Content-Type": "application/xml" } });

    const ctx1 = createExecutionContext();
    const edgeSuburb: GeoLocation = {
      city: "Downers Grove",
      region: "Illinois",
      regionCode: "IL",
      country: "US",
      postalCode: "60515",
      latitude: 41.7959,
      longitude: -88.0112,
      timezone: "America/Chicago",
      source: "cloudflare-edge",
    };
    const metroNews = await fetchLocalNews(edgeSuburb, ctx1, "auto", mockFetch);
    await waitOnExecutionContext(ctx1);
    expect(metroNews.scope).toBe("metro");
    expect(metroNews.locationLabel).toBe("Chicago Area");
    expect(metroNews.metroLabel).toBe("Chicago Area");

    const ctx2 = createExecutionContext();
    const userNaperville: GeoLocation = {
      ...edgeSuburb,
      city: "Naperville",
      latitude: 41.7508,
      longitude: -88.1535,
      source: "user-override",
    };
    const cityNews = await fetchLocalNews(userNaperville, ctx2, "auto", mockFetch);
    await waitOnExecutionContext(ctx2);
    expect(cityNews.scope).toBe("city");
    expect(cityNews.locationLabel).toBe("Naperville, Illinois");
    expect(cityNews.metroLabel).toBe("Chicago Area");
  });

  it("maps WMO weather codes and shapes Open-Meteo responses", async () => {
    expect(describeWeatherCode(0, true).condition).toBe("Clear Sky");
    expect(describeWeatherCode(73, false).icon).toBe("snow");

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          timezone: "America/Chicago",
          timezone_abbreviation: "CST",
          current: {
            time: "2026-12-17T20:00",
            temperature_2m: 31.4,
            apparent_temperature: 24.7,
            relative_humidity_2m: 84,
            wind_speed_10m: 9.2,
            weather_code: 2,
            is_day: 0,
          },
          daily: {
            time: ["2026-12-17", "2026-12-18"],
            weather_code: [2, 71],
            temperature_2m_max: [35.2, 29.8],
            temperature_2m_min: [21.1, 18.4],
            sunrise: ["2026-12-17T07:14", "2026-12-18T07:15"],
            sunset: ["2026-12-17T16:22", "2026-12-18T16:22"],
            precipitation_probability_max: [15, 65],
          },
        }),
        { headers: { "Content-Type": "application/json" } }
      );

    const ctx = createExecutionContext();
    const loc: GeoLocation = {
      city: "Naperville",
      region: "Illinois",
      regionCode: "IL",
      country: "US",
      postalCode: "60540",
      latitude: 41.75,
      longitude: -88.15,
      timezone: "America/Chicago",
      source: "cloudflare-edge",
    };

    const weather = await fetchWeatherForLocation(loc, ctx, mockFetch);
    await waitOnExecutionContext(ctx);
    expect(weather.current.temperatureF).toBe(31);
    expect(weather.current.condition).toBe("Partly Cloudy");
    expect(weather.forecast).toHaveLength(2);
    expect(weather.forecast[1].icon).toBe("snow");
  });

  it("handles Big 4 sports parsing including offseason MLB fallback", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/baseball/mlb/") && !url.includes("season=")) {
        return new Response(JSON.stringify({ team: { displayName: "Colorado Rockies" }, events: [] }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          team: {
            displayName: "Sample Team",
            abbreviation: "DEN",
            recordSummary: "10-4",
            color: "FB4F14",
            logo: "https://example.com/logo.png",
          },
          events: [
            {
              date: "2026-12-15T01:00Z",
              shortName: "KC @ DEN",
              competitions: [
                {
                  status: { type: { state: "post", completed: true, shortDetail: "Final" } },
                  competitors: [
                    { homeAway: "home", winner: true, score: { displayValue: "24" }, team: { abbreviation: "DEN", shortDisplayName: "Broncos" } },
                    { homeAway: "away", winner: false, score: { displayValue: "17" }, team: { abbreviation: "KC", shortDisplayName: "Chiefs" } },
                  ],
                },
              ],
            },
          ],
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    };

    const ctx = createExecutionContext();
    const denverLoc: GeoLocation = {
      city: "Denver",
      region: "Colorado",
      regionCode: "CO",
      country: "US",
      postalCode: "80202",
      latitude: 39.7392,
      longitude: -104.9903,
      timezone: "America/Denver",
      source: "cloudflare-edge",
    };

    const sports = await fetchSportsForLocation(denverLoc, ctx, mockFetch);
    await waitOnExecutionContext(ctx);
    expect(sports.market.id).toBe("denver");
    expect(sports.teams).toHaveLength(4);
    const mlbTeam = sports.teams.find((t) => t.league === "MLB");
    expect(mlbTeam?.seasonState).toBe("offseason");
    expect(sports.teams[0].latestGame?.outcome).toBe("W");
  });
});
