import { reverseGeocode, searchCities } from "./services/geocode";
import { DEFAULT_GALLERY_ALBUM_URL, fetchGalleryAlbum } from "./services/gallery";
import {
  clearModeratorSessionCookie,
  createGuestbookEntry,
  createModeratorSessionCookie,
  deleteGuestbookEntry,
  generateSillyName,
  type GuestbookEnv,
  isModeratorConfigured,
  listGuestbookEntries,
  moderateGuestbookEntry,
  serveGuestbookMedia,
  verifyModeratorPassphrase,
  verifyModeratorRequest,
} from "./services/guestbook";
import {
  fetchCustomM3uPlaylist,
  fetchIptvDirectory,
  fetchPlutoLiveGuide,
  relayIptvStream,
  relayPlutoChannelStream,
  verifyIptvStream,
} from "./services/iptv";
import { buildEdgeTelemetry, resolveLocation } from "./services/location";
import { fetchLocalNews } from "./services/news";
import {
  fetchIcyNowPlaying,
  fetchLocalRadioStations,
  fetchRadioCountries,
  relayRadioStream,
  resolveCustomStream,
  searchRadioStations,
  validateExternalStreamUrl,
} from "./services/radio";
import { fetchSportsForLocation } from "./services/sports";
import { fetchWeatherForLocation } from "./services/weather";

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(self)",
};

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

async function handleCommentsRoute(
  request: Request,
  url: URL,
  env: GuestbookEnv
): Promise<Response> {
  const pathname = url.pathname;
  const db = env.GUESTBOOK_DB;

  if (pathname === "/api/comments/silly-name") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "GET, HEAD" });
    }
    return jsonResponse({ name: generateSillyName() }, 200, { "Cache-Control": "no-store" });
  }

  if (pathname === "/api/comments/mod/status") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "GET, HEAD" });
    }
    const configured = isModeratorConfigured(env);
    const isModerator = configured ? await verifyModeratorRequest(request, env) : false;
    return jsonResponse({ configured, isModerator }, 200, { "Cache-Control": "no-store" });
  }

  if (pathname === "/api/comments/mod/login") {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "POST" });
    }
    if (!isModeratorConfigured(env)) {
      return jsonResponse(
        {
          error:
            "Moderator passphrase is not configured yet. Add MODERATOR_SECRET in Cloudflare Workers secrets.",
          configured: false,
        },
        503,
        { "Cache-Control": "no-store" }
      );
    }
    let payload: { passphrase?: unknown };
    try {
      payload = (await request.json()) as { passphrase?: unknown };
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400, { "Cache-Control": "no-store" });
    }
    const passphrase = typeof payload.passphrase === "string" ? payload.passphrase : "";
    const valid = await verifyModeratorPassphrase(passphrase, env);
    if (!valid) {
      return jsonResponse({ error: "Incorrect moderator passphrase" }, 401, {
        "Cache-Control": "no-store",
      });
    }
    const setCookie = await createModeratorSessionCookie(url, env);
    return jsonResponse(
      { ok: true, isModerator: true },
      200,
      {
        "Cache-Control": "no-store",
        "Set-Cookie": setCookie,
      }
    );
  }

  if (pathname === "/api/comments/mod/logout") {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "POST" });
    }
    return jsonResponse(
      { ok: true, isModerator: false },
      200,
      {
        "Cache-Control": "no-store",
        "Set-Cookie": clearModeratorSessionCookie(url),
      }
    );
  }

  const mediaMatch = pathname.match(/^\/api\/comments\/media\/([0-9a-f-]{36})$/i);
  if (mediaMatch) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "GET, HEAD" });
    }
    const isModerator = await verifyModeratorRequest(request, env);
    return serveGuestbookMedia(request, db, mediaMatch[1], isModerator, SECURITY_HEADERS);
  }

  if (pathname === "/api/comments") {
    if (request.method === "GET" || request.method === "HEAD") {
      const configured = isModeratorConfigured(env);
      const isModerator = configured ? await verifyModeratorRequest(request, env) : false;
      const rawLimit = url.searchParams.get("limit");
      const rawOffset = url.searchParams.get("offset");
      const parsedLimit = rawLimit !== null && rawLimit.trim() !== "" ? Number(rawLimit) : NaN;
      const parsedOffset = rawOffset !== null && rawOffset.trim() !== "" ? Number(rawOffset) : NaN;
      const mediaParam = url.searchParams.get("media");
      const mediaFilter =
        mediaParam === "text" || mediaParam === "audio" || mediaParam === "video"
          ? mediaParam
          : "all";
      const filterParam = url.searchParams.get("filter");
      const visibilityFilter =
        filterParam === "hidden" || filterParam === "all" ? filterParam : "visible";

      const result = await listGuestbookEntries(db, {
        limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 25,
        offset: Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0,
        mediaFilter,
        visibilityFilter,
        isModerator,
        moderatorConfigured: configured,
      });
      return jsonResponse(result, 200, { "Cache-Control": "no-store" });
    }

    if (request.method === "POST") {
      const created = await createGuestbookEntry(request, db);
      if (!created.ok) {
        return jsonResponse({ error: created.error }, created.status, {
          "Cache-Control": "no-store",
        });
      }
      return jsonResponse({ entry: created.entry }, 201, { "Cache-Control": "no-store" });
    }

    return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "GET, HEAD, POST" });
  }

  const entryMatch = pathname.match(/^\/api\/comments\/([0-9a-f-]{36})$/i);
  if (entryMatch) {
    const entryId = entryMatch[1];
    if (request.method !== "PATCH" && request.method !== "DELETE") {
      return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "PATCH, DELETE" });
    }

    const isModerator = await verifyModeratorRequest(request, env);
    if (!isModerator) {
      return jsonResponse({ error: "Moderator authentication required" }, 401, {
        "Cache-Control": "no-store",
      });
    }

    if (request.method === "DELETE") {
      const deleted = await deleteGuestbookEntry(db, entryId);
      if (!deleted) {
        return jsonResponse({ error: "Comment not found" }, 404, { "Cache-Control": "no-store" });
      }
      return jsonResponse({ ok: true, deletedId: entryId }, 200, { "Cache-Control": "no-store" });
    }

    let payload: { isHidden?: unknown; isPinned?: unknown };
    try {
      payload = (await request.json()) as { isHidden?: unknown; isPinned?: unknown };
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400, { "Cache-Control": "no-store" });
    }

    const updated = await moderateGuestbookEntry(db, entryId, {
      isHidden: typeof payload.isHidden === "boolean" ? payload.isHidden : undefined,
      isPinned: typeof payload.isPinned === "boolean" ? payload.isPinned : undefined,
    });
    if (!updated) {
      return jsonResponse({ error: "Comment not found" }, 404, { "Cache-Control": "no-store" });
    }
    return jsonResponse({ entry: updated }, 200, { "Cache-Control": "no-store" });
  }

  return jsonResponse({ error: "Not found", path: pathname }, 404);
}

async function handleApiRoute(
  request: Request,
  url: URL,
  env: GuestbookEnv & { GALLERY_ALBUM_URL?: string },
  ctx: ExecutionContext
): Promise<Response> {
  const pathname = url.pathname;

  if (pathname === "/api/comments" || pathname.startsWith("/api/comments/")) {
    return handleCommentsRoute(request, url, env);
  }

  if (
    (pathname === "/api/iptv/stream" || pathname.startsWith("/api/iptv/pluto/stream")) &&
    request.method === "OPTIONS"
  ) {
    return new Response(null, {
      status: 204,
      headers: {
        ...SECURITY_HEADERS,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "Range, Accept, Content-Type",
      },
    });
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "Method not allowed" }, 405, {
      Allow: "GET, HEAD",
    });
  }

  if (pathname === "/api/health") {
    return jsonResponse(
      { ok: true, service: "remlaplabs", timestamp: new Date().toISOString() },
      200,
      { "Cache-Control": "no-store" }
    );
  }

  if (pathname === "/api/gallery") {
    const bypassCache = url.searchParams.get("refresh") === "1";
    const albumUrl = env.GALLERY_ALBUM_URL || DEFAULT_GALLERY_ALBUM_URL;
    const gallery = await fetchGalleryAlbum(albumUrl, ctx, fetch, bypassCache);
    return jsonResponse(gallery, 200, {
      "Cache-Control": bypassCache ? "no-store" : "public, max-age=600",
    });
  }

  if (pathname === "/api/telemetry") {
    const telemetry = buildEdgeTelemetry(request, url);
    return jsonResponse(telemetry, 200, { "Cache-Control": "no-store" });
  }

  if (pathname === "/api/weather") {
    const location = resolveLocation(request, url);
    const weather = await fetchWeatherForLocation(location, ctx);
    return jsonResponse(weather, 200, { "Cache-Control": "public, max-age=300" });
  }

  if (pathname === "/api/sports") {
    const location = resolveLocation(request, url);
    const sports = await fetchSportsForLocation(location, ctx);
    return jsonResponse(sports, 200, { "Cache-Control": "public, max-age=180" });
  }

  if (pathname === "/api/news") {
    const location = resolveLocation(request, url);
    const scopeParam = url.searchParams.get("scope");
    const scope =
      scopeParam === "city" || scopeParam === "metro" ? scopeParam : "auto";
    const bypassCache = url.searchParams.get("refresh") === "1";
    const news = await fetchLocalNews(location, ctx, scope, fetch, bypassCache);
    return jsonResponse(news, 200, {
      "Cache-Control": bypassCache ? "no-store" : "public, max-age=180",
    });
  }

  if (pathname === "/api/geocode") {
    const q = url.searchParams.get("q") ?? "";
    const results = await searchCities(q);
    return jsonResponse({ results }, 200, { "Cache-Control": "public, max-age=3600" });
  }

  if (pathname === "/api/reverse-geocode") {
    const lat = Number(url.searchParams.get("lat"));
    const lon = Number(url.searchParams.get("lon"));
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      return jsonResponse({ error: "Valid lat and lon query parameters are required" }, 400);
    }
    const result = await reverseGeocode(lat, lon);
    return jsonResponse({ result }, 200, { "Cache-Control": "public, max-age=3600" });
  }

  if (pathname === "/api/radio/local") {
    const location = resolveLocation(request, url);
    const rawLimit = url.searchParams.get("limit");
    const parsedLimit = rawLimit !== null && rawLimit.trim() !== "" ? Number(rawLimit) : NaN;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 60;
    const data = await fetchLocalRadioStations(location, ctx, limit);
    return jsonResponse(data, 200, { "Cache-Control": "public, max-age=300" });
  }

  if (pathname === "/api/radio/search") {
    const q = url.searchParams.get("q") ?? "";
    const tag = url.searchParams.get("tag") ?? "";
    const country = url.searchParams.get("country") ?? "";
    const language = url.searchParams.get("language") ?? "";
    const modeParam = url.searchParams.get("mode");
    const mode =
      modeParam === "top" || modeParam === "trending" || modeParam === "tag" || modeParam === "search"
        ? modeParam
        : undefined;
    const orderParam = url.searchParams.get("order");
    const order =
      orderParam === "clickcount" ||
      orderParam === "votes" ||
      orderParam === "bitrate" ||
      orderParam === "clicktrend"
        ? orderParam
        : undefined;
    const rawLimit = url.searchParams.get("limit");
    const parsedLimit = rawLimit !== null && rawLimit.trim() !== "" ? Number(rawLimit) : NaN;
    const rawOffset = url.searchParams.get("offset");
    const parsedOffset = rawOffset !== null && rawOffset.trim() !== "" ? Number(rawOffset) : NaN;

    const data = await searchRadioStations(
      {
        query: q,
        tag,
        country,
        language,
        mode,
        order,
        limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 36,
        offset: Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0,
      },
      ctx
    );
    return jsonResponse(data, 200, { "Cache-Control": "public, max-age=180" });
  }

  if (pathname === "/api/radio/countries") {
    const data = await fetchRadioCountries(ctx);
    return jsonResponse(data, 200, { "Cache-Control": "public, max-age=43200" });
  }

  if (pathname === "/api/radio/now-playing") {
    const rawUrl = url.searchParams.get("url") ?? "";
    const validated = validateExternalStreamUrl(rawUrl);
    if (!validated) {
      return jsonResponse({ error: "A valid public http(s) stream url is required" }, 400);
    }
    const nowPlaying = await fetchIcyNowPlaying(validated);
    return jsonResponse(nowPlaying, 200, { "Cache-Control": "no-store" });
  }

  if (pathname === "/api/radio/resolve") {
    const rawUrl = url.searchParams.get("url") ?? "";
    const validated = validateExternalStreamUrl(rawUrl);
    if (!validated) {
      return jsonResponse({ error: "A valid public http(s) stream url is required" }, 400);
    }
    const resolved = await resolveCustomStream(validated);
    return jsonResponse(resolved, 200, { "Cache-Control": "no-store" });
  }

  if (pathname === "/api/radio/stream") {
    const rawUrl = url.searchParams.get("url") ?? "";
    const validated = validateExternalStreamUrl(rawUrl);
    if (!validated) {
      return jsonResponse({ error: "A valid public http(s) stream url is required" }, 400);
    }
    const relayed = await relayRadioStream(validated);
    const headers = new Headers(relayed.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(key, value);
    }
    return new Response(relayed.body, {
      status: relayed.status,
      statusText: relayed.statusText,
      headers,
    });
  }

  if (pathname === "/api/iptv/channels") {
    const category = url.searchParams.get("category") ?? "pluto";
    const query = url.searchParams.get("q") ?? "";
    const rawLimit = url.searchParams.get("limit");
    const parsedLimit = rawLimit !== null && rawLimit.trim() !== "" ? Number(rawLimit) : NaN;
    const rawOffset = url.searchParams.get("offset");
    const parsedOffset = rawOffset !== null && rawOffset.trim() !== "" ? Number(rawOffset) : NaN;

    const data = await fetchIptvDirectory(
      {
        category,
        query,
        limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 60,
        offset: Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0,
      },
      ctx
    );
    return jsonResponse(data, 200, { "Cache-Control": "public, max-age=300" });
  }

  if (pathname === "/api/iptv/pluto/guide") {
    const guide = await fetchPlutoLiveGuide(ctx);
    return jsonResponse(guide, 200, { "Cache-Control": "public, max-age=180" });
  }

  const plutoPathMatch = pathname.match(/^\/api\/iptv\/pluto\/stream\/([0-9a-f]{24})(?:\/master\.m3u8)?$/i);
  if (pathname === "/api/iptv/pluto/stream" || plutoPathMatch) {
    const plutoId = (plutoPathMatch ? plutoPathMatch[1] : url.searchParams.get("id") ?? "")
      .trim()
      .toLowerCase();
    if (!/^[0-9a-f]{24}$/.test(plutoId)) {
      return jsonResponse({ error: "A valid 24-character Pluto channel id is required" }, 400);
    }
    const relayed = await relayPlutoChannelStream(plutoId, request, ctx);
    const headers = new Headers(relayed.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(key, value);
    }
    return new Response(relayed.body, {
      status: relayed.status,
      statusText: relayed.statusText,
      headers,
    });
  }

  if (pathname === "/api/iptv/verify") {
    const rawUrl = url.searchParams.get("url") ?? "";
    const validated = validateExternalStreamUrl(rawUrl);
    if (!validated) {
      return jsonResponse({ ok: false, error: "A valid public http(s) stream url is required" }, 400);
    }
    const probe = await verifyIptvStream(validated, ctx);
    return jsonResponse(probe, 200, { "Cache-Control": "no-store" });
  }

  if (pathname === "/api/iptv/m3u") {
    const rawUrl = url.searchParams.get("url") ?? "";
    const validated = validateExternalStreamUrl(rawUrl);
    if (!validated) {
      return jsonResponse({ error: "A valid public http(s) playlist url is required" }, 400);
    }
    const result = await fetchCustomM3uPlaylist(validated);
    return jsonResponse(result, 200, { "Cache-Control": "no-store" });
  }

  if (pathname === "/api/iptv/stream") {
    const rawUrl = url.searchParams.get("url") ?? "";
    const validated = validateExternalStreamUrl(rawUrl);
    if (!validated) {
      return jsonResponse({ error: "A valid public http(s) stream url is required" }, 400);
    }
    const relayed = await relayIptvStream(validated, request, ctx);
    const headers = new Headers(relayed.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(key, value);
    }
    return new Response(relayed.body, {
      status: relayed.status,
      statusText: relayed.statusText,
      headers,
    });
  }

  return jsonResponse({ error: "Not found", path: pathname }, 404);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const startedAt = Date.now();

    try {
      if (url.pathname.startsWith("/api/")) {
        const response = await handleApiRoute(request, url, env, ctx);
        console.log(
          JSON.stringify({
            message: "api_request",
            method: request.method,
            path: url.pathname,
            status: response.status,
            durationMs: Date.now() - startedAt,
          })
        );
        return response;
      }

      const assetResponse = await env.ASSETS.fetch(request);
      const headers = new Headers(assetResponse.headers);
      for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
        headers.set(key, value);
      }
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(
        JSON.stringify({
          message: "unhandled_worker_error",
          method: request.method,
          path: url.pathname,
          error: errorMessage,
          durationMs: Date.now() - startedAt,
        })
      );
      return jsonResponse({ error: "Upstream data temporarily unavailable" }, 502);
    }
  },
} satisfies ExportedHandler<Env>;
