import { createExecutionContext, SELF, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { findNearestMarket } from "../src/markets";
import {
  buildPlutoMasterUrl,
  extractPlutoChannelId,
  fetchCustomM3uPlaylist,
  fetchIptvDirectory,
  fetchPlutoLiveGuide,
  parseM3uChannels,
  relayIptvStream,
  rewriteHlsManifest,
  verifyIptvStream,
} from "../src/services/iptv";
import { fetchLocalNews, parseRssItems, rankAndDedupeNewsItems } from "../src/services/news";
import {
  buildHttpsUpgradeCandidate,
  extractStreamUrlFromPlaylist,
  fetchIcyNowPlaying,
  fetchLocalRadioStations,
  fetchRadioCountries,
  normalizeAudioContentType,
  parseIcyStreamTitle,
  relayRadioStream,
  searchRadioStations,
  validateExternalStreamUrl,
} from "../src/services/radio";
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

  it("prioritizes fresh stories newest-first, collapses near-duplicate coverage, and filters obituaries", () => {
    const nowMs = Date.parse("2026-12-22T02:00:00.000Z");
    const hoursAgo = (h: number) => new Date(nowMs - h * 3600 * 1000).toISOString();

    const ranked = rankAndDedupeNewsItems(
      [
        // Stale 11-day-old story should be dropped when fresh stories exist
        {
          title: "Chicago Bears stadium bill passed by Illinois lawmakers",
          source: "AP",
          link: "https://apnews.com/old-stadium",
          publishedAt: hoursAgo(24 * 11),
        },
        // Three different outlets covering the exact same Naperville shooting — should collapse to 1
        {
          title: "Family mourns mother and daughter killed in Naperville shooting",
          source: "TheGrio",
          link: "https://thegrio.com/story-1",
          publishedAt: hoursAgo(3),
        },
        {
          title: "Woman and daughter killed, son injured in Naperville shooting",
          source: "Yahoo",
          link: "https://yahoo.com/story-2",
          publishedAt: hoursAgo(4),
        },
        {
          title: "Family mourns as mother, daughter killed in Naperville shooting, son injured",
          source: "ABC7",
          link: "https://abc7chicago.com/story-3",
          publishedAt: hoursAgo(5),
        },
        // Obituary should be filtered out
        {
          title: "John Doe Obituary (1945 - 2026) - Naperville, IL - Tribune",
          source: "Legacy",
          link: "https://legacy.com/obit",
          publishedAt: hoursAgo(1),
        },
        // Four other distinct fresh stories
        {
          title: "Naperville City Council approves 2027 downtown parking deck upgrades",
          source: "Daily Herald",
          link: "https://dailyherald.com/parking",
          publishedAt: hoursAgo(2),
        },
        {
          title: "Metra BNSF line adds holiday express trains through DuPage County",
          source: "WGN-TV",
          link: "https://wgntv.com/metra",
          publishedAt: hoursAgo(6),
        },
        {
          title: "Winter storm watch issued for northern Illinois ahead of Christmas Eve",
          source: "NBC 5 Chicago",
          link: "https://nbcchicago.com/weather",
          publishedAt: hoursAgo(1),
        },
        {
          title: "Venture One acquires industrial logistics center in west Naperville",
          source: "REJournals",
          link: "https://rejournals.com/logistics",
          publishedAt: hoursAgo(10),
        },
      ],
      { limit: 5, locationLabel: "Naperville, Illinois", nowMs }
    );

    expect(ranked).toHaveLength(5);
    // Newest first (1h, 2h, 3h, 6h, 10h)
    expect(ranked[0].title).toContain("Winter storm watch");
    expect(ranked[1].title).toContain("downtown parking deck");
    expect(ranked[2].title).toContain("Family mourns mother and daughter");
    expect(ranked[3].title).toContain("Metra BNSF");
    expect(ranked[4].title).toContain("Venture One");
    // Stale 11-day story, obituary, and near-duplicates excluded
    expect(ranked.some((i) => i.title.includes("stadium bill"))).toBe(false);
    expect(ranked.some((i) => i.title.includes("Obituary"))).toBe(false);
    expect(ranked.filter((i) => i.title.includes("shooting"))).toHaveLength(1);
  });

  it("queries recency-filtered feeds and bypasses cache when refresh=1 is requested", async () => {
    const requestedUrls: string[] = [];
    let callBatch = 0;
    const nowIso = new Date().toISOString();
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(url);
      const tag = callBatch === 0 ? "Initial" : "Refreshed";
      const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>
        <item><title>${tag} Local Transit Expansion Approved By Board</title><link>https://example.com/${tag}-1</link><pubDate>${nowIso}</pubDate><source>WGN</source></item>
        <item><title>${tag} Downtown Holiday Market Sets Attendance Record</title><link>https://example.com/${tag}-2</link><pubDate>${nowIso}</pubDate><source>ABC7</source></item>
        <item><title>${tag} Lakefront Trail Winter Maintenance Begins Today</title><link>https://example.com/${tag}-3</link><pubDate>${nowIso}</pubDate><source>CBS</source></item>
        <item><title>${tag} School District Announces Spring Robotics Showcase</title><link>https://example.com/${tag}-4</link><pubDate>${nowIso}</pubDate><source>NBC5</source></item>
        <item><title>${tag} Riverwalk Park Lighting Festival Opens Tonight</title><link>https://example.com/${tag}-5</link><pubDate>${nowIso}</pubDate><source>Tribune</source></item>
      </channel></rss>`;
      return new Response(xml, { headers: { "Content-Type": "application/xml" } });
    };

    const loc: GeoLocation = {
      city: "Aurora",
      region: "Illinois",
      regionCode: "IL",
      country: "US",
      postalCode: "60505",
      latitude: 41.7606,
      longitude: -88.3201,
      timezone: "America/Chicago",
      source: "user-override",
    };

    const ctx1 = createExecutionContext();
    const first = await fetchLocalNews(loc, ctx1, "city", mockFetch, false);
    await waitOnExecutionContext(ctx1);
    expect(first.items[0].title).toContain("Initial");
    expect(requestedUrls.some((u) => u.includes("news.google.com/rss/headlines/section/geo/"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("when%3A3d"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("bing.com/news/search") && u.includes("qft="))).toBe(true);

    // Without bypassCache, cached result is returned
    callBatch = 1;
    const ctx2 = createExecutionContext();
    const cached = await fetchLocalNews(loc, ctx2, "city", mockFetch, false);
    await waitOnExecutionContext(ctx2);
    expect(cached.items[0].title).toContain("Initial");

    // With bypassCache=true, fresh feed is fetched
    const ctx3 = createExecutionContext();
    const refreshed = await fetchLocalNews(loc, ctx3, "city", mockFetch, true);
    await waitOnExecutionContext(ctx3);
    expect(refreshed.items[0].title).toContain("Refreshed");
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

  it("serves Radio Player page and places Radio Player tab between Front Page and Projects on all pages", async () => {
    for (const path of ["/", "/radio", "/projects"]) {
      const res = await SELF.fetch(`https://remlaplabs.com${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      const html = await res.text();
      const fpIdx = html.indexOf(">Front Page<");
      const radioIdx = html.indexOf(">Radio Player<");
      const projIdx = html.indexOf(">Projects<");
      expect(fpIdx).toBeGreaterThan(-1);
      expect(radioIdx).toBeGreaterThan(fpIdx);
      expect(projIdx).toBeGreaterThan(radioIdx);
    }

    const radioRes = await SELF.fetch("https://remlaplabs.com/radio");
    const radioHtml = await radioRes.text();
    expect(radioHtml).toContain("radio-manifest.json");
    expect(radioHtml).toContain("Radio Friendly Channel Shifter");
    expect(radioHtml).toContain("My Playlists");
    expect(radioHtml).toContain("Local Dial");
  });

  it("blocks private/loopback/invalid URLs on radio proxy and metadata endpoints", async () => {
    expect(validateExternalStreamUrl("https://stream.wbez.org/live.mp3")).not.toBeNull();
    expect(validateExternalStreamUrl("http://icecast.example.org:8000/stream")).not.toBeNull();
    expect(validateExternalStreamUrl("http://127.0.0.1:8000/stream")).toBeNull();
    expect(validateExternalStreamUrl("http://localhost/stream")).toBeNull();
    expect(validateExternalStreamUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(validateExternalStreamUrl("http://192.168.1.10/stream")).toBeNull();
    expect(validateExternalStreamUrl("http://10.0.0.5/stream")).toBeNull();
    expect(validateExternalStreamUrl("https://user:pass@example.com/stream")).toBeNull();
    expect(validateExternalStreamUrl("file:///etc/passwd")).toBeNull();

    for (const endpoint of ["/api/radio/now-playing", "/api/radio/stream", "/api/radio/resolve"]) {
      const bad = await SELF.fetch(
        `https://remlaplabs.com${endpoint}?url=${encodeURIComponent("http://127.0.0.1/secret")}`
      );
      expect(bad.status).toBe(400);
    }
  });

  it("parses ICY StreamTitle metadata and unwraps .pls/.m3u playlists while preserving HLS", async () => {
    const parsed = parseIcyStreamTitle("StreamTitle='Miles Davis - So What';StreamUrl='';");
    expect(parsed.artist).toBe("Miles Davis");
    expect(parsed.track).toBe("So What");
    expect(parsed.streamTitle).toBe("Miles Davis - So What");

    const pls = "[playlist]\nNumberOfEntries=1\nFile1=https://stream.example.org/jazz.mp3\n";
    expect(extractStreamUrlFromPlaylist(pls, "audio/x-scpls")).toBe(
      "https://stream.example.org/jazz.mp3"
    );

    const hls = "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=128000\nchunklist.m3u8\n";
    expect(extractStreamUrlFromPlaylist(hls, "application/vnd.apple.mpegurl")).toBeNull();

    // Verify streaming ICY metadata binary extraction
    const metaint = 16;
    const metaPayload = "StreamTitle='Khruangbin - Time (You and I)';";
    const metaBytes = new TextEncoder().encode(metaPayload);
    const lenByte = Math.ceil(metaBytes.byteLength / 16);
    const paddedMeta = new Uint8Array(lenByte * 16);
    paddedMeta.set(metaBytes);

    const frame = new Uint8Array(metaint + 1 + paddedMeta.byteLength);
    frame[metaint] = lenByte;
    frame.set(paddedMeta, metaint + 1);

    const mockFetch: typeof fetch = async () =>
      new Response(frame, {
        status: 200,
        headers: {
          "content-type": "audio/mpeg",
          "icy-metaint": String(metaint),
          "icy-name": "WBEZ Chicago",
          "icy-genre": "Public Radio",
          "icy-br": "128",
        },
      });

    const np = await fetchIcyNowPlaying(new URL("https://stream.example.org/live.mp3"), mockFetch);
    expect(np.supported).toBe(true);
    expect(np.artist).toBe("Khruangbin");
    expect(np.track).toBe("Time (You and I)");
    expect(np.stationName).toBe("WBEZ Chicago");
    expect(np.bitrate).toBe(128);
  });

  it("ranks local stations by proximity and city match and searches global stations", async () => {
    const mockStations = [
      {
        stationuuid: "far-1",
        name: "Springfield Talk 980",
        url_resolved: "https://far.example.org/live.mp3",
        country: "United States",
        countrycode: "US",
        state: "Illinois",
        tags: "talk,news",
        codec: "MP3",
        bitrate: 128,
        hls: 0,
        lastcheckok: 1,
        clickcount: 200,
        votes: 50,
        geo_lat: 39.7817,
        geo_long: -89.6501,
      },
      {
        stationuuid: "near-1",
        name: "Naperville Community Radio",
        url_resolved: "https://naperville.example.org/stream.aac",
        country: "United States",
        countrycode: "US",
        state: "Illinois",
        tags: "indie,local",
        codec: "AAC",
        bitrate: 192,
        hls: 0,
        lastcheckok: 1,
        clickcount: 150,
        votes: 40,
        geo_lat: 41.7508,
        geo_long: -88.1535,
      },
      {
        stationuuid: "dup-near",
        name: "Naperville Community Radio Duplicate",
        url_resolved: "https://naperville.example.org/stream.aac/",
        country: "United States",
        countrycode: "US",
        state: "Illinois",
        tags: "indie",
        codec: "AAC",
        bitrate: 192,
        hls: 0,
        lastcheckok: 1,
        clickcount: 10,
        votes: 1,
        geo_lat: 41.7508,
        geo_long: -88.1535,
      },
    ];

    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify(mockStations), {
        headers: { "Content-Type": "application/json" },
      });

    const ctx1 = createExecutionContext();
    const loc: GeoLocation = {
      city: "Naperville",
      region: "Illinois",
      regionCode: "IL",
      country: "US",
      postalCode: "60540",
      latitude: 41.7508,
      longitude: -88.1535,
      timezone: "America/Chicago",
      source: "user-override",
    };

    const localRes = await fetchLocalRadioStations(loc, ctx1, 20, mockFetch);
    await waitOnExecutionContext(ctx1);
    expect(localRes.stations).toHaveLength(2); // deduplicated!
    expect(localRes.stations[0].id).toBe("near-1");
    expect(localRes.stations[0].distanceMiles).toBe(0);

    const ctx2 = createExecutionContext();
    const searchRes = await searchRadioStations({ query: "Naperville", limit: 10 }, ctx2, mockFetch);
    await waitOnExecutionContext(ctx2);
    expect(searchRes.stations).toHaveLength(2);
    expect(searchRes.mode).toBe("search");
  });

  it("auto-upgrades standard-port HTTP streams to HTTPS and normalizes audio/aacp MIME type", async () => {
    expect(
      buildHttpsUpgradeCandidate(new URL("http://stream.abacast.net/direct/audacy-wscrfmaac-imc"))?.toString()
    ).toBe("https://stream.abacast.net/direct/audacy-wscrfmaac-imc");
    expect(
      buildHttpsUpgradeCandidate(new URL("http://icecast.example.org:8000/stream"))
    ).toBeNull();
    expect(normalizeAudioContentType("audio/aacp")).toBe("audio/aac");
    expect(normalizeAudioContentType("audio/mp3; charset=utf-8")).toBe("audio/mpeg");

    const requestedUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(url);
      return new Response(new Uint8Array([0xff, 0xf1, 0x50, 0x80]), {
        status: 200,
        headers: { "content-type": "audio/aacp" },
      });
    };

    const relayed = await relayRadioStream(
      new URL("http://stream.abacast.net/direct/audacy-wscrfmaac-imc"),
      mockFetch
    );
    expect(relayed.status).toBe(200);
    expect(requestedUrls[0]).toBe("https://stream.abacast.net/direct/audacy-wscrfmaac-imc");
    expect(relayed.headers.get("Content-Type")).toBe("audio/aac");
    await relayed.body?.cancel();
  });

  it("exposes Drive Mode markup and normalizes full worldwide countries directory", async () => {
    const radioRes = await SELF.fetch("https://remlaplabs.com/radio");
    const html = await radioRes.text();
    expect(html).toContain("open-drive-mode-btn");
    expect(html).toContain("drive-mode-overlay");

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify([
          { iso_3166_1: "US", name: "The United States Of America", stationcount: 12000 },
          { iso_3166_1: "JM", name: "Jamaica", stationcount: 85 },
          { iso_3166_1: "GR", name: "Greece", stationcount: 2088 },
          { iso_3166_1: "XX", name: "Empty", stationcount: 0 },
        ]),
        { headers: { "Content-Type": "application/json" } }
      );

    const ctx = createExecutionContext();
    const res = await fetchRadioCountries(ctx, mockFetch);
    await waitOnExecutionContext(ctx);
    expect(res.countries).toHaveLength(3);
    expect(res.countries.map((c) => c.code)).toEqual(["GR", "JM", "US"]);
    expect(res.countries.find((c) => c.code === "US")?.name).toBe("United States");
  });

  it("places Remlap IPTV directly to the right of Radio Player across all pages and serves dark cinema studio", async () => {
    for (const path of ["/", "/radio", "/iptv", "/projects"]) {
      const res = await SELF.fetch(`https://remlaplabs.com${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      const html = await res.text();
      const fpIdx = html.indexOf(">Front Page<");
      const radioIdx = html.indexOf(">Radio Player<");
      const iptvIdx = html.indexOf(">Remlap IPTV<");
      const projIdx = html.indexOf(">Projects<");
      expect(fpIdx).toBeGreaterThan(-1);
      expect(radioIdx).toBeGreaterThan(fpIdx);
      expect(iptvIdx).toBeGreaterThan(radioIdx);
      expect(projIdx).toBeGreaterThan(iptvIdx);
    }

    const iptvRes = await SELF.fetch("https://remlaplabs.com/iptv");
    const iptvHtml = await iptvRes.text();
    expect(iptvHtml).toContain('data-theme="dark"');
    expect(iptvHtml).toContain("iptv-manifest.json");
    expect(iptvHtml).toContain("Favorites Quick-Surf");
    expect(iptvHtml).toContain("Live TV Guide");
    expect(iptvHtml).toContain("On Demand");
    expect(iptvHtml).toContain("DVR Library");
    expect(iptvHtml).toContain("Cast &amp; Wireless TV Handoff");
  });

  it("parses M3U channel lineups while filtering geo-blocked and private SSRF entries", () => {
    const sampleM3u = `#EXTM3U
#EXTINF:-1 tvg-id="ABCNews.us@HD" tvg-logo="https://example.com/abc.png" group-title="News;General",ABC News Live (1080p)
https://streams.example.com/abc/master.m3u8
#EXTINF:-1 tvg-id="Dup.us" group-title="News",Duplicate Feed (1080p)
https://streams.example.com/abc/master.m3u8/
#EXTINF:-1 tvg-id="Blocked.us" group-title="News",Geo Blocked Feed [Geo-blocked]
https://streams.example.com/geo/master.m3u8
#EXTINF:-1 tvg-id="Internal.us" group-title="News",SSRF Attempt
https://127.0.0.1/internal.m3u8
#EXTINF:-1 tvg-id="SciFi.gb@SD" group-title="Movies",Retro Sci-Fi (720p)
https://streams.example.co.uk/scifi/index.m3u8
`;
    const channels = parseM3uChannels(sampleM3u, "Fallback", true);
    expect(channels).toHaveLength(2);
    expect(channels[0].name).toBe("ABC News Live");
    expect(channels[0].resolution).toBe("1080p");
    expect(channels[0].category).toBe("News");
    expect(channels[0].country).toBe("US");
    expect(channels[0].logo).toBe("https://example.com/abc.png");
    expect(channels[1].name).toBe("Retro Sci-Fi");
    expect(channels[1].country).toBe("GB");
  });

  it("rewrites HLS master & media manifest URIs and blocks SSRF on IPTV endpoints", async () => {
    const rawManifest = `#EXTM3U
#EXT-X-VERSION:6
#EXT-X-MAP:URI="init.mp4"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="English",URI="audio/eng.m3u8"
#EXTINF:6.000,
segments/chunk-001.m4s
#EXTINF:6.000,
http://169.254.169.254/latest/meta-data
`;
    const rewritten = rewriteHlsManifest(
      rawManifest,
      new URL("https://cdn.broadcaster.example/live/ch101/master.m3u8")
    );
    expect(rewritten).toContain(
      `URI="/api/iptv/stream?url=${encodeURIComponent("https://cdn.broadcaster.example/live/ch101/init.mp4")}"`
    );
    expect(rewritten).toContain(
      `URI="/api/iptv/stream?url=${encodeURIComponent("https://cdn.broadcaster.example/live/ch101/audio/eng.m3u8")}"`
    );
    expect(rewritten).toContain(
      `/api/iptv/stream?url=${encodeURIComponent("https://cdn.broadcaster.example/live/ch101/segments/chunk-001.m4s")}`
    );
    expect(rewritten).not.toContain("169.254.169.254");

    for (const endpoint of ["/api/iptv/stream", "/api/iptv/m3u"]) {
      const bad = await SELF.fetch(
        `https://remlaplabs.com${endpoint}?url=${encodeURIComponent("http://127.0.0.1:8080/playlist.m3u8")}`
      );
      expect(bad.status).toBe(400);
    }

    const preflight = await SELF.fetch("https://remlaplabs.com/api/iptv/stream", {
      method: "OPTIONS",
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("validates redirect hops, relays byte-range VOD streams, and filters IPTV directory", async () => {
    // 1. Block malicious 302 redirect targeting loopback/metadata IP
    const ssrfRedirectFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { Location: "http://127.0.0.1/admin" },
      });
    const blockedRelay = await relayIptvStream(
      new URL("https://public.example.com/live.m3u8"),
      new Request("https://remlaplabs.com/api/iptv/stream?url=https://public.example.com/live.m3u8"),
      ssrfRedirectFetch
    );
    expect(blockedRelay.status).toBe(403);

    // 2. Forward Range requests and preserve 206 Partial Content + CORS headers for VOD & DVR capture
    let observedRange: string | null = null;
    const rangeMockFetch: typeof fetch = async (_input, init) => {
      const hdrs = new Headers(init?.headers);
      observedRange = hdrs.get("Range");
      return new Response(new Uint8Array([0x00, 0x00, 0x00, 0x18]), {
        status: 206,
        headers: {
          "Content-Type": "video/mp4",
          "Content-Range": "bytes 0-3/1000",
          "Accept-Ranges": "bytes",
        },
      });
    };
    const vodRelay = await relayIptvStream(
      new URL("https://archive.example.org/movies/charade.mp4"),
      new Request("https://remlaplabs.com/api/iptv/stream", {
        headers: { Range: "bytes=0-3" },
      }),
      rangeMockFetch
    );
    expect(observedRange).toBe("bytes=0-3");
    expect(vodRelay.status).toBe(206);
    expect(vodRelay.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(vodRelay.headers.get("Content-Range")).toBe("bytes 0-3/1000");
    await vodRelay.body?.cancel();

    // 3. Directory filtering & custom M3U parsing
    const m3uFeed = `#EXTM3U
#EXTINF:-1 tvg-id="NASA.us" group-title="Science",NASA Public (1080p)
https://nasa.example.org/live.m3u8
#EXTINF:-1 tvg-id="JazzTV.us" group-title="Music",Smooth Jazz TV (720p)
https://jazz.example.org/live.m3u8
`;
    const feedMock: typeof fetch = async () =>
      new Response(m3uFeed, { status: 200, headers: { "Content-Type": "text/plain" } });
    const ctx = createExecutionContext();
    const dir = await fetchIptvDirectory({ category: "science", query: "nasa" }, ctx, feedMock);
    await waitOnExecutionContext(ctx);
    expect(dir.total).toBe(1);
    expect(dir.channels[0].name).toBe("NASA Public");

    const custom = await fetchCustomM3uPlaylist(
      new URL("https://lists.example.org/custom.m3u"),
      feedMock
    );
    expect(custom.channels).toHaveLength(2);
  });

  it("extracts Pluto channel IDs, rewrites 2400+ char JWT manifests, and sniffs #EXTM3U bytes", async () => {
    const modernMarvelsId = "65775d29dfed030008cb3db2";
    const ancientAliensId = "6887a8fd8e92b5e0a7244e88";

    expect(extractPlutoChannelId(new URL(`https://jmp2.uk/plu-${modernMarvelsId}.m3u8`))).toBe(
      modernMarvelsId
    );
    expect(
      extractPlutoChannelId(
        new URL(
          `https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/${ancientAliensId}/master.m3u8`
        )
      )
    ).toBe(ancientAliensId);
    // Already-signed v2 JWT URLs must NOT be re-extracted in an infinite loop
    expect(
      extractPlutoChannelId(
        new URL(
          `https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/v2/stitch/hls/channel/${ancientAliensId}/master.m3u8?jwt=eyJhbGciOiJIUzI1NiJ9`
        )
      )
    ).toBeNull();

    // Long 2,400-character JWT variant URLs must pass validateExternalStreamUrl (8 KB limit) & rewrite cleanly
    const longJwt = "eyJhbGciOiJIUzI1NiJ9." + "a".repeat(2300) + ".sig";
    const longVariantUrl = `https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/v2/stitch/hls/channel/${modernMarvelsId}/2851600/playlist.m3u8?jwt=${longJwt}`;
    expect(validateExternalStreamUrl(longVariantUrl)).not.toBeNull();

    const plutoVariantManifest = `#EXTM3U
#EXT-X-VERSION:4
#EXT-X-KEY:METHOD=AES-128,URI="https://siloh-ns1.plutotv.net/live/v1/prd/ModernMarvelsUS/0.key"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="English",URI="${longVariantUrl}"
#EXTINF:5.0,
https://siloh-ns1.plutotv.net/live/v1/prd/ModernMarvelsUS/seg-0001.ts
`;
    const rewrittenPluto = rewriteHlsManifest(
      plutoVariantManifest,
      new URL(
        `https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/v2/stitch/hls/channel/${modernMarvelsId}/master.m3u8`
      )
    );
    // Long .m3u8 audio/variant URI is proxied without blanking URI=""
    expect(rewrittenPluto).toContain(
      `URI="/api/iptv/stream?url=${encodeURIComponent(longVariantUrl)}"`
    );
    // siloh-*.plutotv.net .key and .ts assets stay direct CDN links (they serve ACAO: *)
    expect(rewrittenPluto).toContain(
      `URI="https://siloh-ns1.plutotv.net/live/v1/prd/ModernMarvelsUS/0.key"`
    );
    expect(rewrittenPluto).toContain(
      "\nhttps://siloh-ns1.plutotv.net/live/v1/prd/ModernMarvelsUS/seg-0001.ts"
    );

    // First-chunk #EXTM3U byte-sniffing rewrites non-.m3u8 playlist URLs served as text/plain
    const sniffMockFetch: typeof fetch = async () =>
      new Response("#EXTM3U\n#EXTINF:6.0,\nchunk-01.ts\n", {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    const sniffed = await relayIptvStream(
      new URL("https://stream.broadcaster.example/live/people-are-awesome/feed"),
      new Request("https://remlaplabs.com/api/iptv/stream"),
      sniffMockFetch
    );
    expect(sniffed.status).toBe(200);
    expect(sniffed.headers.get("X-Remlap-Iptv-Relay")).toBe("hls-manifest");
    const sniffedBody = await sniffed.text();
    expect(sniffedBody).toContain(
      `/api/iptv/stream?url=${encodeURIComponent("https://stream.broadcaster.example/live/people-are-awesome/chunk-01.ts")}`
    );

    // Transparent jmp2.uk -> Pluto v4 boot JWT stitcher upgrade
    const plutoBootMock: typeof fetch = async (input) => {
      const u = String(input);
      if (u.startsWith("https://boot.pluto.tv/v4/start")) {
        return new Response(
          JSON.stringify({
            sessionToken: "mock-jwt-token",
            stitcherParams: "appName=web&deviceType=web",
            servers: {
              stitcher: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      expect(u).toContain(`/v2/stitch/hls/channel/${modernMarvelsId}/master.m3u8`);
      expect(u).toContain("jwt=mock-jwt-token");
      return new Response("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=2500000\n720p/playlist.m3u8\n", {
        status: 200,
        headers: { "Content-Type": "application/vnd.apple.mpegurl" },
      });
    };

    const masterUrl = await buildPlutoMasterUrl(modernMarvelsId, undefined, plutoBootMock);
    expect(masterUrl.toString()).toContain("jwt=mock-jwt-token");

    const upgradedRelay = await relayIptvStream(
      new URL(`https://jmp2.uk/plu-${modernMarvelsId}.m3u8`),
      new Request("https://remlaplabs.com/api/iptv/stream"),
      plutoBootMock
    );
    expect(upgradedRelay.status).toBe(200);
    const upgradedText = await upgradedRelay.text();
    expect(upgradedText).toContain("720p%2Fplaylist.m3u8");
  });

  it("parses Pluto live EPG guide, probes stream health, and blocks invalid/SSRF requests", async () => {
    const now = Date.now();
    const startIso = new Date(now - 900000).toISOString();
    const stopIso = new Date(now + 2700000).toISOString();

    const plutoApiMock: typeof fetch = async () =>
      new Response(
        JSON.stringify([
          {
            _id: "65775d29dfed030008cb3db2",
            name: "Modern Marvels by HISTORY",
            number: 601,
            category: "History + Science",
            summary: "Engineering breakthroughs and industrial wonders.",
            isStitched: true,
            colorLogoPNG: { path: "https://images.pluto.tv/channels/65775d29dfed030008cb3db2/colorLogoPNG.png" },
            timelines: [
              {
                start: startIso,
                stop: stopIso,
                title: "Modern Marvels",
                episode: {
                  name: "Bullet Trains",
                  description: "High-speed rail engineering across Japan and Europe.",
                },
              },
            ],
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const ctx = createExecutionContext();
    const guide = await fetchPlutoLiveGuide(ctx, plutoApiMock);
    expect(guide.channels).toHaveLength(1);
    expect(guide.channels[0].timelines[0].title).toBe("Modern Marvels: Bullet Trains");

    const dir = await fetchIptvDirectory({ category: "pluto", query: "bullet" }, ctx, plutoApiMock);
    await waitOnExecutionContext(ctx);
    expect(dir.total).toBe(1);
    expect(dir.channels[0].onNowTitle).toBe("Modern Marvels: Bullet Trains");

    const verifyOk = await verifyIptvStream(
      new URL("https://mumbai-edge.smartplaytv.in/PeopleAreAwesome/index.m3u8"),
      undefined,
      async () =>
        new Response("#EXTM3U\n#EXT-X-VERSION:3\n", {
          status: 200,
          headers: { "Content-Type": "application/vnd.apple.mpegurl" },
        })
    );
    expect(verifyOk.ok).toBe(true);
    expect(verifyOk.isHls).toBe(true);

    const badPluto = await SELF.fetch("https://remlaplabs.com/api/iptv/pluto/stream?id=not-hex");
    expect(badPluto.status).toBe(400);

    const badVerify = await SELF.fetch(
      `https://remlaplabs.com/api/iptv/verify?url=${encodeURIComponent("http://127.0.0.1:8080/live.m3u8")}`
    );
    expect(badVerify.status).toBe(400);
  });
});

