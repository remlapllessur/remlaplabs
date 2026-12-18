import { reverseGeocode, searchCities } from "./services/geocode";
import { buildEdgeTelemetry, resolveLocation } from "./services/location";
import { fetchLocalNews } from "./services/news";
import { fetchSportsForLocation } from "./services/sports";
import { fetchWeatherForLocation } from "./services/weather";

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self)",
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

async function handleApiRoute(
  request: Request,
  url: URL,
  ctx: ExecutionContext
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "Method not allowed" }, 405, {
      Allow: "GET, HEAD",
    });
  }

  const pathname = url.pathname;

  if (pathname === "/api/health") {
    return jsonResponse(
      { ok: true, service: "remlaplabs", timestamp: new Date().toISOString() },
      200,
      { "Cache-Control": "no-store" }
    );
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
    const news = await fetchLocalNews(location, ctx, scope);
    return jsonResponse(news, 200, { "Cache-Control": "public, max-age=300" });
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

  return jsonResponse({ error: "Not found", path: pathname }, 404);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const startedAt = Date.now();

    try {
      if (url.pathname.startsWith("/api/")) {
        const response = await handleApiRoute(request, url, ctx);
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
