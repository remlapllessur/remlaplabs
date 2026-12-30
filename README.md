# Remlap Labs (`remlaplabs.com`)

Edge-powered personal lab and local daily briefing built on **Cloudflare Workers + Static Assets**, following Cloudflare Workers production best practices.

## Features

- **Headline Masthead & Future-Ready Navigation**: Editorial broadsheet masthead with Daylight / Darkroom theme toggle, `°F / °C` unit switcher, city override modal, and structured navigation across Front Page, Radio Player, Remlap IPTV, Projects, Comments, and Photo Gallery, with an upcoming **About** page.
- **Photo Gallery** (`/gallery`, `/api/gallery`): Live-synced photography archive powered by a public Google Photos shared album (`GALLERY_ALBUM_URL` in `wrangler.jsonc`) cached at the Cloudflare edge. Features an aspect-ratio-preserving balanced masonry grid, orientation and year filters, Newest/Oldest/Shuffle sorting, compact density toggle, manual sync refresh, and a full-screen darkroom lightbox with keyboard/swipe navigation, filmstrip, slideshow mode, and full-resolution downloads.
- **Comments & Guestbook** (`/comments`, `/api/comments`, `/api/comments/media/:id`, `/api/comments/mod/*`): Community guestbook backed by Cloudflare D1 (`GUESTBOOK_DB`) supporting text notes, in-browser microphone audio recording or audio file uploads (up to 8 MB), and in-browser camera video recording or video file uploads (up to 15 MB, streamed in 512 KB D1 chunks with HTTP Range scrubbing). Visitors can enter their own display name or leave it blank / roll a random silly alias. Includes passphrase-protected Moderator Mode (`MODERATOR_SECRET` Worker secret with constant-time verification and `HttpOnly` signed session cookies) to pin, hide/restore, or permanently delete posts and their media.
- **Local Time & Weather** (`/api/weather`): Live local ticking clock, timezone/UTC offset, sunrise/sunset daylight window, current conditions, and 4-day outlook powered by Open-Meteo using Cloudflare's `request.cf` geolocation.
- **Local Sports Teams Results — Big 4 Pro Leagues** (`/api/sports`): Nearest North American market resolver (NFL, NBA, MLB, NHL) with live/recent scores, records, offseason fallback, and upcoming matchups via ESPN's public scoreboard endpoints.
- **Top 5 Local News Stories** (`/api/news`): Top 5 local headlines parsed and deduplicated from Google News Geo RSS (with local search fallback).
- **User Data That Can Be Gathered** (`/api/telemetry` + client-side inspector): Transparent, zero-storage inspection of:
  - Operating System (`navigator.userAgentData` + UA fallback, CPU cores, memory hint, touch support)
  - Browser Engine (Blink/Gecko/WebKit, browser version, viewport/screen, WebGL renderer, connection/protocol)
  - Language Preferences (`navigator.languages`, echoed HTTP `Accept-Language`, locale formatting)
  - Time Zone (Browser vs. Cloudflare Edge timezone consistency check for VPN/travel detection)
  - Privacy Settings (Global Privacy Control, Do Not Track, cookies, media preferences, storage quota, read-only permission states, edge colo/ASN)
  - Live Behavior Tracking (real-time pointer coordinates, velocity, trail canvas, scroll depth, active/idle session clock, click/key count-only counters, and `IntersectionObserver` section dwell time with Pause & Reset controls)
- **Remlap IPTV Studio** (`/iptv`, `/api/iptv/channels`, `/api/iptv/pluto/guide`, `/api/iptv/pluto/stream`, `/api/iptv/verify`, `/api/iptv/m3u`, `/api/iptv/stream`): Cinema-dark Pluto-style live television guide with 88 curated HD channels (including *People Are Awesome*, *Modern Marvels*, *Ancient Aliens*, *MythBusters*, *Wipeout*, and live news/sports), a 470+ verified Pluto TV FAST channel directory with real-time episode guide sync, Favorites Quick-Surf shelf, 18 full-length On-Demand films & NASA documentaries, multi-protocol Casting, authenticated Pluto v4 JWT edge stitching + `#EXTM3U` byte-sniffing CORS relay with multi-CDN failover, and a 3-layer IndexedDB video DVR with scheduled recording timers.

## Workers Best Practices Applied

- `wrangler.jsonc` with current `compatibility_date` (`2026-12-18`) and `nodejs_compat`
- Workers **Logs** and **Traces** observability enabled (`observability.enabled` + `observability.traces.enabled`)
- Static Assets binding (`ASSETS`) with `run_worker_first: ["/api/*"]`
- Generated types via `wrangler types` (`worker-configuration.d.ts`, no hand-written `Env`)
- Non-blocking Cloudflare Cache API writes via `ctx.waitUntil(...)`
- Structured JSON logging, explicit `try/catch` error handling (no `passThroughOnException`), zero module-level mutable request state
- Runtime tests via `@cloudflare/vitest-plugin`

## Commands

```bash
npm install
npm run types      # Regenerate worker-configuration.d.ts from wrangler.jsonc
npm run typecheck  # TypeScript strict check
npm test           # Run Workers runtime tests with @cloudflare/vitest-plugin
npm run dev        # Start local Wrangler dev server
npm run deploy     # Deploy to Cloudflare Workers (remlaplabs)
```
