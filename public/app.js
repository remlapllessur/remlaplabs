(() => {
  "use strict";

  const STORAGE_KEYS = {
    location: "remlaplabs_location_v1",
    theme: "remlaplabs_theme_v1",
    unit: "remlaplabs_unit_v1",
  };

  const PRESET_CITIES = [
    { name: "Naperville", region: "Illinois", regionCode: "IL", country: "US", latitude: 41.7508, longitude: -88.1535, timezone: "America/Chicago" },
    { name: "Chicago", region: "Illinois", regionCode: "IL", country: "US", latitude: 41.8781, longitude: -87.6298, timezone: "America/Chicago" },
    { name: "New York", region: "New York", regionCode: "NY", country: "US", latitude: 40.7128, longitude: -74.006, timezone: "America/New_York" },
    { name: "Los Angeles", region: "California", regionCode: "CA", country: "US", latitude: 34.0522, longitude: -118.2437, timezone: "America/Los_Angeles" },
    { name: "Denver", region: "Colorado", regionCode: "CO", country: "US", latitude: 39.7392, longitude: -104.9903, timezone: "America/Denver" },
    { name: "Seattle", region: "Washington", regionCode: "WA", country: "US", latitude: 47.6062, longitude: -122.3321, timezone: "America/Los_Angeles" },
    { name: "Miami", region: "Florida", regionCode: "FL", country: "US", latitude: 25.7617, longitude: -80.1918, timezone: "America/New_York" },
    { name: "Boston", region: "Massachusetts", regionCode: "MA", country: "US", latitude: 42.3601, longitude: -71.0589, timezone: "America/New_York" },
  ];

  const state = {
    unit: "F",
    theme: "light",
    edgeTelemetry: null,
    activeLocation: null,
    isOverride: false,
    weather: null,
    newsScope: "auto",
    clockTimer: null,
  };

  /* ---------- Safe Storage Helpers ---------- */

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      if (value === null) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Storage blocked by browser settings
    }
  }

  /* ---------- DOM & Formatting Utilities ---------- */

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (key === "class") {
        node.className = val;
      } else if (key === "text") {
        node.textContent = val;
      } else if (val !== null && val !== undefined) {
        node.setAttribute(key, String(val));
      }
    }
    for (const child of children) {
      if (typeof child === "string") {
        node.appendChild(document.createTextNode(child));
      } else if (child) {
        node.appendChild(child);
      }
    }
    return node;
  }

  function formatTemp(tempF) {
    if (typeof tempF !== "number" || !Number.isFinite(tempF)) return "—";
    if (state.unit === "C") {
      return `${Math.round(((tempF - 32) * 5) / 9)}°C`;
    }
    return `${Math.round(tempF)}°F`;
  }

  function formatShortTemp(tempF) {
    if (typeof tempF !== "number" || !Number.isFinite(tempF)) return "—";
    if (state.unit === "C") {
      return `${Math.round(((tempF - 32) * 5) / 9)}°`;
    }
    return `${Math.round(tempF)}°`;
  }

  function formatWind(mph) {
    if (typeof mph !== "number" || !Number.isFinite(mph)) return "—";
    if (state.unit === "C") {
      return `${Math.round(mph * 1.60934)} km/h`;
    }
    return `${Math.round(mph)} mph`;
  }

  function formatRelativeTime(isoString) {
    if (!isoString) return "";
    const diffMs = Date.now() - Date.parse(isoString);
    if (!Number.isFinite(diffMs)) return "";
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  function formatIsoTimeShort(isoLike) {
    if (!isoLike) return "—";
    const tIndex = isoLike.indexOf("T");
    if (tIndex === -1) return isoLike;
    const [hh, mm] = isoLike.slice(tIndex + 1, tIndex + 6).split(":").map(Number);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return isoLike;
    const suffix = hh >= 12 ? "PM" : "AM";
    const hr12 = hh % 12 || 12;
    return `${hr12}:${String(mm).padStart(2, "0")} ${suffix}`;
  }

  function formatDayName(dateStr, idx) {
    if (idx === 0) return "Today";
    const parts = dateStr.split("-").map(Number);
    if (parts.length !== 3) return dateStr;
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12));
    return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(dt);
  }

  function formatShortDate(iso) {
    if (!iso) return "";
    const parsed = Date.parse(iso);
    if (!Number.isFinite(parsed)) return "";
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(parsed));
  }

  function locationQueryString(loc) {
    if (!loc || !state.isOverride) return "";
    const params = new URLSearchParams({
      lat: String(loc.latitude),
      lon: String(loc.longitude),
      city: loc.city,
      region: loc.region || "",
      regionCode: loc.regionCode || "",
      country: loc.country || "US",
      tz: loc.timezone || "UTC",
    });
    return `?${params.toString()}`;
  }

  function weatherSvgMarkup(iconKey) {
    const icons = {
      "clear-day": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="32" cy="32" r="12"/><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4.2 4.2M44.8 44.8 49 49M49 15l-4.2 4.2M19.2 44.8 15 49"/></svg>`,
      "clear-night": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M44 38.5A16 16 0 0 1 25.5 20a16 16 0 1 0 18.5 18.5Z"/></svg>`,
      "partly-cloudy-day": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="8"/><path d="M24 10v3M10 24h3M14.2 14.2l2.1 2.1M33.8 14.2l-2.1 2.1"/><path d="M22 48h24a10 10 0 0 0 1.4-19.9A13 13 0 0 0 22.5 31 8.5 8.5 0 0 0 22 48Z"/></svg>`,
      "partly-cloudy-night": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M29 14a9 9 0 0 0-9.5 11.5"/><path d="M22 48h24a10 10 0 0 0 1.4-19.9A13 13 0 0 0 22.5 31 8.5 8.5 0 0 0 22 48Z"/></svg>`,
      cloudy: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 46h28a11 11 0 0 0 1.5-21.9A14 14 0 0 0 20.5 28 9.5 9.5 0 0 0 18 46Z"/></svg>`,
      fog: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 24h40M8 33h48M16 42h32M22 50h20"/></svg>`,
      drizzle: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 39h28a10 10 0 0 0 1.4-19.9A13 13 0 0 0 22.5 22 8.5 8.5 0 0 0 18 39Z"/><path d="M24 46v4M32 48v4M40 46v4"/></svg>`,
      rain: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 38h28a10 10 0 0 0 1.4-19.9A13 13 0 0 0 22.5 21 8.5 8.5 0 0 0 18 38Z"/><path d="M23 45l-3 8M33 45l-3 8M43 45l-3 8"/></svg>`,
      snow: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 38h28a10 10 0 0 0 1.4-19.9A13 13 0 0 0 22.5 21 8.5 8.5 0 0 0 18 38Z"/><circle cx="24" cy="48" r="1.8" fill="currentColor"/><circle cx="33" cy="51" r="1.8" fill="currentColor"/><circle cx="42" cy="48" r="1.8" fill="currentColor"/></svg>`,
      thunderstorm: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 37h28a10 10 0 0 0 1.4-19.9A13 13 0 0 0 22.5 20 8.5 8.5 0 0 0 18 37Z"/><path d="M34 38l-6 10h7l-4 10"/></svg>`,
    };
    return icons[iconKey] || icons.cloudy;
  }

  /* ---------- Theme & Units ---------- */

  function applyTheme(nextTheme, persist = false) {
    state.theme = nextTheme;
    document.documentElement.setAttribute("data-theme", nextTheme);
    const btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.textContent = nextTheme === "dark" ? "Light" : "Dark";
    if (persist) writeStorage(STORAGE_KEYS.theme, nextTheme);
  }

  function initThemeAndUnits() {
    const savedTheme = readStorage(STORAGE_KEYS.theme);
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(savedTheme === "dark" || savedTheme === "light" ? savedTheme : prefersDark ? "dark" : "light");

    const savedUnit = readStorage(STORAGE_KEYS.unit);
    if (savedUnit === "C" || savedUnit === "F") {
      state.unit = savedUnit;
      const unitBtn = document.getElementById("unit-toggle-btn");
      if (unitBtn) unitBtn.textContent = `°${state.unit}`;
    }

    const themeBtn = document.getElementById("theme-toggle-btn");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        applyTheme(state.theme === "dark" ? "light" : "dark", true);
      });
    }

    const unitBtn = document.getElementById("unit-toggle-btn");
    if (unitBtn) {
      unitBtn.addEventListener("click", () => {
        state.unit = state.unit === "F" ? "C" : "F";
        unitBtn.textContent = `°${state.unit}`;
        writeStorage(STORAGE_KEYS.unit, state.unit);
        if (state.weather) renderWeather(state.weather);
      });
    }
  }

  /* ---------- Local Clock ---------- */

  function getUtcOffsetLabel(timeZone, date) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        timeZoneName: "shortOffset",
      }).formatToParts(date);
      return parts.find((p) => p.type === "timeZoneName")?.value || "UTC";
    } catch {
      return "UTC";
    }
  }

  function startClock(timeZone) {
    if (state.clockTimer) clearInterval(state.clockTimer);

    const clockEl = document.getElementById("live-clock");
    const dateEl = document.getElementById("live-date");
    const tzEl = document.getElementById("clock-timezone");
    const offsetEl = document.getElementById("clock-offset");
    if (!clockEl || !dateEl) return;

    const safeTz = (() => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
        return timeZone;
      } catch {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      }
    })();

    const tick = () => {
      const now = new Date();
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: safeTz,
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }).formatToParts(now);

      const h = parts.find((p) => p.type === "hour")?.value || "12";
      const m = parts.find((p) => p.type === "minute")?.value || "00";
      const s = parts.find((p) => p.type === "second")?.value || "00";
      const dp = parts.find((p) => p.type === "dayPeriod")?.value || "";

      clockEl.textContent = `${h}:${m}:${s}`;
      clockEl.appendChild(el("span", { class: "clock-ampm", text: dp }));

      dateEl.textContent = new Intl.DateTimeFormat("en-US", {
        timeZone: safeTz,
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(now);

      tzEl.textContent = safeTz;
      offsetEl.textContent = getUtcOffsetLabel(safeTz, now);
    };

    tick();
    state.clockTimer = setInterval(tick, 1000);
  }

  /* ---------- Weather Rendering ---------- */

  function renderWeather(data) {
    state.weather = data;
    document.getElementById("weather-icon").innerHTML = weatherSvgMarkup(data.current.icon);
    document.getElementById("weather-temp").textContent = formatTemp(data.current.temperatureF);
    document.getElementById("weather-condition").textContent = data.current.condition;
    document.getElementById("weather-feels").textContent = `Feels like ${formatTemp(data.current.feelsLikeF)}`;

    const locText = [data.location.city, data.location.region].filter(Boolean).join(", ");
    document.getElementById("weather-location-pill").textContent = locText;
    document.getElementById("weather-hilo").textContent = `${formatShortTemp(data.today.tempMaxF)} / ${formatShortTemp(data.today.tempMinF)}`;
    document.getElementById("weather-wind").textContent = formatWind(data.current.windMph);
    document.getElementById("weather-humidity").textContent = `${data.current.humidity}%`;
    document.getElementById("weather-precip").textContent = `${data.today.precipProbability}%`;

    const sunrise = formatIsoTimeShort(data.today.sunrise);
    const sunset = formatIsoTimeShort(data.today.sunset);
    document.getElementById("clock-sun").textContent = `${sunrise} – ${sunset}`;
    document.getElementById("clock-coords").textContent = `${data.location.latitude.toFixed(2)}°, ${data.location.longitude.toFixed(2)}°`;
    document.getElementById("weather-updated").textContent = `Updated ${formatRelativeTime(data.fetchedAt) || "just now"}`;

    if (data.location.timezone) {
      startClock(data.location.timezone);
    }

    const strip = document.getElementById("weather-forecast");
    strip.innerHTML = "";
    for (let i = 0; i < data.forecast.length; i++) {
      const day = data.forecast[i];
      const temps = el("div", { class: "forecast-day-temps", text: formatShortTemp(day.tempMaxF) }, [
        el("span", { text: formatShortTemp(day.tempMinF) }),
      ]);
      strip.appendChild(
        el("div", { class: "forecast-day" }, [
          el("div", { class: "forecast-day-name", text: formatDayName(day.date, i) }),
          el("div", { class: "forecast-day-cond", text: day.condition, title: day.condition }),
          temps,
        ])
      );
    }
  }

  /* ---------- Sports Rendering (with explicit Offseason status) ---------- */

  function renderSports(data) {
    const label = document.getElementById("sports-market-label");
    label.textContent =
      data.market.distanceMiles <= 10
        ? data.market.name
        : `${data.market.name} · ${data.market.distanceMiles} mi`;

    const container = document.getElementById("sports-list");
    container.innerHTML = "";

    if (!data.teams || data.teams.length === 0) {
      container.appendChild(el("div", { class: "status-note", text: "No local pro sports results available right now." }));
      return;
    }

    for (const team of data.teams) {
      const isOffseason = team.seasonState === "offseason";
      const badge = el("div", { class: "team-badge" });
      if (team.logo) {
        const img = el("img", { src: team.logo, alt: `${team.teamName} logo`, loading: "lazy" });
        img.addEventListener("error", () => {
          badge.textContent = team.abbr;
        });
        badge.appendChild(img);
      } else {
        badge.textContent = team.abbr;
      }

      const topLineChildren = [el("span", { class: "league-tag", text: team.league })];
      if (team.record) {
        topLineChildren.push(
          el("span", {
            class: "team-record",
            text: isOffseason ? `Final: ${team.record}` : team.record,
          })
        );
      }

      const infoChildren = [
        el("div", { class: "team-topline" }, topLineChildren),
        el("div", { class: "team-name", text: team.teamName }),
      ];

      if (team.nextGame) {
        infoChildren.push(
          el("div", {
            class: "team-next",
            text: isOffseason
              ? `Next scheduled: ${team.nextGame.matchup}`
              : `Next: ${team.nextGame.matchup} · ${team.nextGame.statusDetail}`,
          })
        );
      }

      const scoreCol = el("div", { class: "team-score-col" });
      const g = team.latestGame;

      if (isOffseason) {
        scoreCol.appendChild(el("span", { class: "outcome-pill outcome-offseason", text: "OFFSEASON" }));
        if (g && g.teamScore !== null && g.opponentScore !== null) {
          const vsPrefix = g.isHome ? "vs" : "@";
          scoreCol.appendChild(
            el("div", { class: "score-sub", text: `Last: ${g.outcome} ${g.teamScore}–${g.opponentScore} ${vsPrefix} ${g.opponentAbbr}` })
          );
        } else {
          scoreCol.appendChild(el("div", { class: "score-sub", text: "Season concluded" }));
        }
      } else if (g && g.teamScore !== null && g.opponentScore !== null) {
        let pillClass = "outcome-pill outcome-neutral";
        let pillText = g.outcome;
        if (g.outcome === "W") {
          pillClass = "outcome-pill outcome-w";
          pillText = "WIN";
        } else if (g.outcome === "L") {
          pillClass = "outcome-pill outcome-l";
          pillText = "LOSS";
        } else if (g.outcome === "LIVE") {
          pillClass = "outcome-pill outcome-live";
          pillText = "LIVE";
        }

        const vsPrefix = g.isHome ? "vs" : "@";
        scoreCol.appendChild(el("span", { class: pillClass, text: pillText }));
        scoreCol.appendChild(
          el("div", { class: "score-line", text: `${g.teamScore}–${g.opponentScore} ${vsPrefix} ${g.opponentAbbr}` })
        );
        scoreCol.appendChild(el("div", { class: "score-sub", text: g.statusDetail || formatShortDate(g.date) }));
      } else {
        scoreCol.appendChild(el("span", { class: "outcome-pill outcome-neutral", text: "SCHEDULE" }));
        scoreCol.appendChild(el("div", { class: "score-sub", text: "Awaiting next game" }));
      }

      container.appendChild(
        el("div", { class: isOffseason ? "sports-row sports-row--offseason" : "sports-row" }, [
          el("div", { class: "team-identity" }, [badge, el("div", { class: "team-info" }, infoChildren)]),
          scoreCol,
        ])
      );
    }
  }

  /* ---------- Top 5 Local News Rendering ---------- */

  function renderNews(data) {
    document.getElementById("news-location-label").textContent = data.locationLabel;
    const scopeBtn = document.getElementById("news-scope-btn");
    if (scopeBtn) {
      if (data.metroLabel) {
        scopeBtn.hidden = false;
        const nextScope = data.scope === "metro" ? "city" : "metro";
        scopeBtn.setAttribute("data-next-scope", nextScope);
        scopeBtn.textContent =
          nextScope === "metro" ? data.metroLabel : data.cityLabel.split(",")[0];
      } else {
        scopeBtn.hidden = true;
      }
    }
    const list = document.getElementById("news-list");
    list.innerHTML = "";

    if (!data.items || data.items.length === 0) {
      list.appendChild(
        el("li", { class: "news-item" }, [
          el("div", { class: "status-note", text: "No local news stories returned for this location right now." }),
        ])
      );
      return;
    }

    data.items.slice(0, 5).forEach((item, idx) => {
      const rank = String(idx + 1).padStart(2, "0");
      const metaChildren = [el("span", { class: "news-source", text: item.source })];
      const rel = formatRelativeTime(item.publishedAt);
      if (rel) {
        metaChildren.push(el("span", { text: "·" }));
        metaChildren.push(el("span", { text: rel }));
      }

      const link = el(
        "a",
        {
          class: "news-link",
          href: item.link,
          target: "_blank",
          rel: "noopener noreferrer",
        },
        [
          el("span", { class: "news-rank", text: rank }),
          el("div", {}, [
            el("div", { class: "news-headline", text: item.title }),
            el("div", { class: "news-meta" }, metaChildren),
          ]),
          el("span", { class: "news-arrow", text: "↗", "aria-hidden": "true" }),
        ]
      );

      list.appendChild(el("li", { class: "news-item" }, [link]));
    });
  }

  /* ---------- Transparent User Data Inspector ---------- */

  function renderKvList(containerId, rows) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = "";
    for (const [key, value] of rows) {
      container.appendChild(
        el("div", { class: "kv-row" }, [
          el("dt", { class: "kv-key", text: key }),
          el("dd", { class: "kv-val", text: value }),
        ])
      );
    }
  }

  function detectOsFallback(ua) {
    if (/Windows NT 10\.0/.test(ua)) return "Windows 10/11";
    if (/Windows NT/.test(ua)) return "Windows";
    if (/Mac OS X ([\d_]+)/.test(ua)) {
      const ver = RegExp.$1.replace(/_/g, ".");
      return `macOS ${ver}`;
    }
    if (/CrOS/.test(ua)) return "ChromeOS";
    if (/Android ([\d.]+)/.test(ua)) return `Android ${RegExp.$1}`;
    if (/iPhone|iPad|iPod/.test(ua)) return "iOS / iPadOS";
    if (/Linux/.test(ua)) return "Linux";
    return "Unknown OS";
  }

  function detectBrowserAndEngine(ua) {
    let engine = "Unknown";
    if (/Gecko\/\d/.test(ua) && !/KHTML|like Gecko/.test(ua)) {
      engine = "Gecko";
    } else if (/AppleWebKit/.test(ua) && (/Chrome|Chromium|Edg|OPR/.test(ua))) {
      engine = "Blink";
    } else if (/AppleWebKit/.test(ua)) {
      engine = "WebKit";
    } else if (/Gecko/.test(ua)) {
      engine = "Gecko";
    }

    let browser = "Unknown Browser";
    if (/Edg\/([\d.]+)/.test(ua)) browser = `Edge ${RegExp.$1}`;
    else if (/OPR\/([\d.]+)/.test(ua)) browser = `Opera ${RegExp.$1}`;
    else if (/Firefox\/([\d.]+)/.test(ua)) browser = `Firefox ${RegExp.$1}`;
    else if (/Chrome\/([\d.]+)/.test(ua)) browser = `Chrome ${RegExp.$1}`;
    else if (/Version\/([\d.]+).*Safari/.test(ua)) browser = `Safari ${RegExp.$1}`;

    return { engine, browser };
  }

  function detectGpuRenderer() {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (!gl) return "Unavailable";
      const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
      if (!debugExt) return "Masked by browser";
      const renderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
      if (!renderer) return "Masked";
      const cleaned = String(renderer)
        .replace(/^ANGLE\s*\(([^,]+,\s*)?/, "")
        .replace(/\)+$/, "")
        .trim();
      return cleaned.length > 42 ? `${cleaned.slice(0, 41).trim()}…` : cleaned;
    } catch {
      return "Restricted";
    }
  }

  async function queryPermissionState(name) {
    if (!navigator.permissions || !navigator.permissions.query) return "unsupported";
    try {
      const status = await navigator.permissions.query({ name });
      return status.state;
    } catch {
      return "n/a";
    }
  }

  async function populateTelemetryPanels(edgeData) {
    if (!document.getElementById("telemetry-os")) return;

    const ua = navigator.userAgent || "";
    const { engine, browser } = detectBrowserAndEngine(ua);

    let osName = detectOsFallback(ua);
    let architecture = navigator.platform || "Unknown";
    let mobileFlag = /Mobi|Android/i.test(ua) ? "Mobile" : "Desktop";

    if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === "function") {
      try {
        const hi = await navigator.userAgentData.getHighEntropyValues([
          "platform",
          "platformVersion",
          "architecture",
          "bitness",
          "model",
        ]);
        if (hi.platform) {
          osName = hi.platformVersion ? `${hi.platform} ${hi.platformVersion}` : hi.platform;
        }
        if (hi.architecture) {
          architecture = hi.bitness ? `${hi.architecture} (${hi.bitness}-bit)` : hi.architecture;
        }
        mobileFlag = navigator.userAgentData.mobile ? "Mobile" : "Desktop";
      } catch {
        // Fallback already populated
      }
    }

    const cores = navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} logical cores` : "Masked";
    const memory = navigator.deviceMemory ? `~${navigator.deviceMemory} GB` : "Not exposed";
    const touch = navigator.maxTouchPoints > 0 ? `Yes (${navigator.maxTouchPoints} pts)` : "No (pointer)";

    document.getElementById("badge-os").textContent = mobileFlag;
    renderKvList("telemetry-os", [
      ["Operating System", osName],
      ["Architecture / Platform", architecture],
      ["CPU Threads", cores],
      ["Device Memory Hint", memory],
      ["Touch Input", touch],
    ]);

    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const netSummary = conn
      ? [conn.effectiveType, conn.downlink ? `${conn.downlink} Mbps` : null].filter(Boolean).join(" · ")
      : "Not exposed";

    document.getElementById("badge-engine").textContent = engine;
    renderKvList("telemetry-engine", [
      ["Rendering Engine", engine],
      ["Browser", browser],
      ["Viewport / Screen", `${window.innerWidth}×${window.innerHeight} / ${screen.width}×${screen.height} @${window.devicePixelRatio || 1}x`],
      ["WebGL GPU", detectGpuRenderer()],
      ["Connection / Protocol", `${netSummary} (${edgeData?.network?.httpProtocol || "HTTP"})`],
    ]);

    const primaryLang = navigator.language || "Unknown";
    const langList = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages.join(", ")
      : primaryLang;
    const numberSample = new Intl.NumberFormat(primaryLang).format(1234567.89);
    const acceptHeader = edgeData?.headers?.acceptLanguage || "Not received";

    document.getElementById("badge-lang").textContent = primaryLang;
    renderKvList("telemetry-lang", [
      ["Primary Language", primaryLang],
      ["Preferred Order", langList],
      ["HTTP Accept-Language", acceptHeader],
      ["Number Format", numberSample],
      ["Calendar / Locale", Intl.DateTimeFormat().resolvedOptions().calendar || "gregory"],
    ]);

    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown";
    const edgeTz = edgeData?.location?.timezone || "Unknown";
    const now = new Date();
    const janOffset = new Date(now.getFullYear(), 0, 1).getTimezoneOffset();
    const julOffset = new Date(now.getFullYear(), 6, 1).getTimezoneOffset();
    const isDst = Math.max(janOffset, julOffset) !== now.getTimezoneOffset();
    const tzMatches = browserTz === edgeTz || edgeData?.location?.source === "local-fallback";

    const tzBadge = document.getElementById("badge-tz");
    tzBadge.textContent = tzMatches ? "Edge Match" : "VPN / Mismatch";
    tzBadge.className = `panel-badge ${tzMatches ? "panel-badge--ok" : "panel-badge--warn"}`;

    renderKvList("telemetry-tz", [
      ["Browser Time Zone", browserTz],
      ["Cloudflare Edge TZ", edgeTz],
      ["UTC Offset", getUtcOffsetLabel(browserTz, now)],
      ["Daylight Saving", isDst ? "Active (DST)" : "Standard Time"],
      ["Edge vs. Browser", tzMatches ? "Consistent" : "Differs (VPN, proxy, or travel)"],
    ]);

    const gpc =
      navigator.globalPrivacyControl === true || edgeData?.headers?.secGpc === "1"
        ? "Enabled (Sec-GPC: 1)"
        : "Not set";
    const dntRaw = navigator.doNotTrack || edgeData?.headers?.dnt;
    const dnt = dntRaw === "1" || dntRaw === "yes" ? "Enabled (DNT: 1)" : "Not set";
    const colorPref = window.matchMedia("(prefers-color-scheme: dark)").matches ? "Dark" : "Light";
    const motionPref = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "Reduced" : "No preference";
    const contrastPref = window.matchMedia("(prefers-contrast: more)").matches ? "More contrast" : "Standard";

    let storageInfo = "Unavailable";
    if (navigator.storage && typeof navigator.storage.estimate === "function") {
      try {
        const est = await navigator.storage.estimate();
        const quotaGb = est.quota ? `${(est.quota / (1024 ** 3)).toFixed(1)} GB quota` : "Unknown";
        const usedKb = est.usage ? `${Math.round(est.usage / 1024)} KB used` : "0 KB used";
        storageInfo = `${usedKb} / ${quotaGb}`;
      } catch {
        storageInfo = "Blocked";
      }
    }

    const [geoPerm, notifPerm] = await Promise.all([
      queryPermissionState("geolocation"),
      queryPermissionState("notifications"),
    ]);

    const edgeOrg = edgeData?.network?.asOrganization
      ? `${edgeData.network.asOrganization} (AS${edgeData.network.asn ?? "?"})`
      : edgeData?.network?.colo || "Local";

    document.getElementById("badge-privacy").textContent =
      gpc.startsWith("Enabled") || dnt.startsWith("Enabled") ? "Privacy Signals On" : "Default";

    renderKvList("telemetry-privacy", [
      ["Global Privacy Control", gpc],
      ["Do Not Track (DNT)", dnt],
      ["Cookies Enabled", navigator.cookieEnabled ? "Yes" : "Blocked"],
      ["WebDriver / Automation", navigator.webdriver ? "Detected" : "None detected"],
      ["System Theme / Motion", `${colorPref} · ${motionPref}`],
      ["Contrast Preference", contrastPref],
      ["Storage Quota", storageInfo],
      ["Permissions (Read-Only)", `Geo: ${geoPerm} · Notif: ${notifPerm}`],
      ["Cloudflare Edge Node", `${edgeData?.network?.colo || "LOCAL"} · ${edgeData?.network?.tlsVersion || "TLS"}`],
      ["Network / ASN", edgeOrg],
    ]);
  }

  /* ---------- Live Behavior Tracking Monitor ---------- */

  function initLiveBehaviorTracker() {
    const canvas = document.getElementById("behavior-canvas");
    if (!canvas) return;

    const tracker = {
      paused: false,
      x: 0,
      y: 0,
      lastMoveTs: 0,
      velocity: 0,
      distancePx: 0,
      scrollPct: 0,
      maxScrollPct: 0,
      clicks: 0,
      keys: 0,
      resizes: 0,
      copies: 0,
      activeSeconds: 0,
      lastInputTs: Date.now(),
      lastTarget: "none yet",
      trail: [],
      dwell: { weather: 0, news: 0, sports: 0, telemetry: 0 },
      visibleSections: new Set(),
    };

    const ctx2d = canvas.getContext("2d");

    function drawTrail() {
      if (!ctx2d) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx2d.clearRect(0, 0, w, h);

      const accent = getComputedStyle(document.documentElement)
        .getPropertyValue("--accent-primary")
        .trim() || "#b83d1b";
      const muted = getComputedStyle(document.documentElement)
        .getPropertyValue("--rule-medium")
        .trim() || "rgba(20,23,26,0.16)";

      ctx2d.strokeStyle = muted;
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(w / 2, 0);
      ctx2d.lineTo(w / 2, h);
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();

      if (tracker.trail.length < 2) return;

      for (let i = 1; i < tracker.trail.length; i++) {
        const p0 = tracker.trail[i - 1];
        const p1 = tracker.trail[i];
        const alpha = i / tracker.trail.length;
        ctx2d.strokeStyle = accent;
        ctx2d.globalAlpha = 0.18 + alpha * 0.82;
        ctx2d.lineWidth = 1.6 + alpha * 1.5;
        ctx2d.beginPath();
        ctx2d.moveTo(p0.nx * w, p0.ny * h);
        ctx2d.lineTo(p1.nx * w, p1.ny * h);
        ctx2d.stroke();
      }

      const tip = tracker.trail[tracker.trail.length - 1];
      ctx2d.globalAlpha = 1;
      ctx2d.fillStyle = accent;
      ctx2d.beginPath();
      ctx2d.arc(tip.nx * w, tip.ny * h, 4.5, 0, Math.PI * 2);
      ctx2d.fill();
    }

    function formatClockSec(totalSec) {
      const m = Math.floor(totalSec / 60);
      const s = totalSec % 60;
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    function renderBehavior() {
      document.getElementById("beh-cursor").textContent = `${tracker.x}, ${tracker.y}`;
      document.getElementById("beh-velocity").textContent = `${tracker.velocity} px/s · ${Math.round(tracker.distancePx).toLocaleString()} px`;
      document.getElementById("beh-scroll").textContent = `${tracker.scrollPct}%`;
      document.getElementById("beh-scroll-max").textContent = `Max reached: ${tracker.maxScrollPct}%`;
      document.getElementById("beh-active").textContent = formatClockSec(tracker.activeSeconds);

      const isIdle = Date.now() - tracker.lastInputTs > 15000;
      const visText = document.visibilityState === "visible" ? "Visible" : "Hidden";
      const focusText = document.hasFocus() ? (isIdle ? "Idle" : "Focused") : "Blurred";
      document.getElementById("beh-focus").textContent = `${visText} · ${focusText}`;

      document.getElementById("beh-clicks").textContent = `${tracker.clicks} ${tracker.clicks === 1 ? "click" : "clicks"}`;
      document.getElementById("beh-keys").textContent = `${tracker.keys} keys · ${tracker.resizes} resizes`;
      document.getElementById("beh-last-target").textContent = `Last click: ${tracker.lastTarget}`;

      const maxDwell = Math.max(1, ...Object.values(tracker.dwell));
      for (const key of ["weather", "news", "sports", "telemetry"]) {
        const val = tracker.dwell[key];
        document.getElementById(`dwell-${key}-val`).textContent = `${val}s`;
        document.getElementById(`dwell-${key}-bar`).style.width = `${Math.round((val / maxDwell) * 100)}%`;
      }
    }

    function updateScroll() {
      if (tracker.paused) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
      tracker.scrollPct = pct;
      if (pct > tracker.maxScrollPct) tracker.maxScrollPct = pct;
      tracker.lastInputTs = Date.now();
      renderBehavior();
    }

    window.addEventListener("pointermove", (e) => {
      if (tracker.paused) return;
      const now = performance.now();
      const dx = e.clientX - tracker.x;
      const dy = e.clientY - tracker.y;
      const dist = Math.hypot(dx, dy);
      if (tracker.lastMoveTs > 0 && dist < 400) {
        tracker.distancePx += dist;
        const dtSec = Math.max(0.016, (now - tracker.lastMoveTs) / 1000);
        tracker.velocity = Math.round(dist / dtSec);
      }
      tracker.x = Math.round(e.clientX);
      tracker.y = Math.round(e.clientY);
      tracker.lastMoveTs = now;
      tracker.lastInputTs = Date.now();

      const nx = Math.min(1, Math.max(0, e.clientX / Math.max(1, window.innerWidth)));
      const ny = Math.min(1, Math.max(0, e.clientY / Math.max(1, window.innerHeight)));
      tracker.trail.push({ nx, ny });
      if (tracker.trail.length > 48) tracker.trail.shift();

      drawTrail();
      renderBehavior();
    }, { passive: true });

    window.addEventListener("scroll", updateScroll, { passive: true });

    document.addEventListener("click", (e) => {
      if (tracker.paused) return;
      if (e.target && e.target.closest && e.target.closest("#behavior-pause-btn, #behavior-reset-btn")) {
        return;
      }
      tracker.clicks += 1;
      tracker.lastInputTs = Date.now();
      const target = e.target;
      if (target && target.tagName) {
        const tag = target.tagName.toLowerCase();
        const id = target.id ? `#${target.id}` : "";
        tracker.lastTarget = `${tag}${id}`;
      }
      renderBehavior();
    });

    document.addEventListener("keydown", () => {
      if (tracker.paused) return;
      // Intentionally count-only: never reads or stores e.key / typed characters.
      tracker.keys += 1;
      tracker.lastInputTs = Date.now();
      renderBehavior();
    });

    window.addEventListener("resize", () => {
      if (tracker.paused) return;
      tracker.resizes += 1;
      renderBehavior();
    });

    document.addEventListener("copy", () => {
      if (tracker.paused) return;
      tracker.copies += 1;
      tracker.lastTarget = `copy event (#${tracker.copies})`;
      renderBehavior();
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const key = entry.target.getAttribute("data-dwell-key");
            if (!key) continue;
            if (entry.isIntersecting) {
              tracker.visibleSections.add(key);
            } else {
              tracker.visibleSections.delete(key);
            }
          }
        },
        { threshold: 0.25 }
      );
      document.querySelectorAll("[data-dwell-key]").forEach((node) => observer.observe(node));
    }

    setInterval(() => {
      if (tracker.paused || document.visibilityState !== "visible") return;
      if (Date.now() - tracker.lastInputTs <= 30000) {
        tracker.activeSeconds += 1;
      }
      for (const key of tracker.visibleSections) {
        if (key in tracker.dwell) {
          tracker.dwell[key] += 1;
        }
      }
      renderBehavior();
    }, 1000);

    document.getElementById("behavior-pause-btn").addEventListener("click", (e) => {
      tracker.paused = !tracker.paused;
      e.currentTarget.textContent = tracker.paused ? "Resume" : "Pause";
      const badge = document.getElementById("behavior-state-badge");
      badge.textContent = tracker.paused ? "Paused" : "Tracking Live";
      badge.className = `panel-badge ${tracker.paused ? "panel-badge--warn" : "panel-badge--ok"}`;
    });

    document.getElementById("behavior-reset-btn").addEventListener("click", () => {
      tracker.distancePx = 0;
      tracker.velocity = 0;
      tracker.maxScrollPct = tracker.scrollPct;
      tracker.clicks = 0;
      tracker.keys = 0;
      tracker.resizes = 0;
      tracker.copies = 0;
      tracker.activeSeconds = 0;
      tracker.lastTarget = "reset";
      tracker.trail = [];
      tracker.dwell = { weather: 0, news: 0, sports: 0, telemetry: 0 };
      drawTrail();
      renderBehavior();
    });

    updateScroll();
    drawTrail();
    renderBehavior();
  }

  /* ---------- Modals: City Switcher, Precise GPS & Roadmap ---------- */

  function initModals() {
    const cityModal = document.getElementById("city-modal");
    const roadmapModal = document.getElementById("roadmap-modal");
    const searchInput = document.getElementById("city-search-input");
    const resultsBox = document.getElementById("city-search-results");
    const gpsBtn = document.getElementById("use-gps-btn");
    const gpsStatus = document.getElementById("gps-status");

    const openModal = (modal) => {
      if (!modal) return;
      modal.classList.add("is-open");
      if (modal === cityModal && searchInput) {
        if (gpsStatus) gpsStatus.textContent = "";
        setTimeout(() => searchInput.focus(), 50);
      }
    };
    const closeModal = (modal) => {
      if (modal) modal.classList.remove("is-open");
    };

    const openCityBtn = document.getElementById("open-city-btn");
    const refineBtn = document.getElementById("masthead-refine-btn");
    if (openCityBtn) openCityBtn.addEventListener("click", () => openModal(cityModal));
    if (refineBtn) refineBtn.addEventListener("click", () => openModal(cityModal));

    const closeCityBtn = document.getElementById("close-city-modal");
    if (closeCityBtn) closeCityBtn.addEventListener("click", () => closeModal(cityModal));
    if (cityModal) {
      cityModal.addEventListener("click", (e) => {
        if (e.target === cityModal) closeModal(cityModal);
      });
    }

    const closeRoadmapBtn = document.getElementById("close-roadmap-modal");
    if (closeRoadmapBtn) closeRoadmapBtn.addEventListener("click", () => closeModal(roadmapModal));
    if (roadmapModal) {
      roadmapModal.addEventListener("click", (e) => {
        if (e.target === roadmapModal) closeModal(roadmapModal);
      });
    }

    document.querySelectorAll(".roadmap-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-roadmap");
        if (roadmapModal) {
          roadmapModal.querySelectorAll("[data-roadmap-item]").forEach((item) => {
            item.classList.toggle("is-highlighted", item.getAttribute("data-roadmap-item") === target);
          });
          openModal(roadmapModal);
        }
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeModal(cityModal);
        closeModal(roadmapModal);
      }
    });

    if (gpsBtn) {
      gpsBtn.addEventListener("click", () => {
        if (!navigator.geolocation) {
          gpsStatus.textContent = "Browser geolocation is not available.";
          return;
        }
        gpsStatus.textContent = "Requesting browser location…";
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const { latitude, longitude } = pos.coords;
            gpsStatus.textContent = "Matching city…";
            try {
              const res = await fetch(
                `/api/reverse-geocode?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
              );
              const data = await res.json();
              const resolved = data.result;
              const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
              selectCustomLocation(
                {
                  name: resolved?.name || "Current Location",
                  region: resolved?.region || "",
                  regionCode: resolved?.regionCode || "",
                  country: resolved?.country || "US",
                  latitude,
                  longitude,
                  timezone: browserTz,
                },
                "browser-gps"
              );
              gpsStatus.textContent = "";
              closeModal(cityModal);
            } catch {
              gpsStatus.textContent = "Could not resolve city name. Try searching below.";
            }
          },
          (err) => {
            gpsStatus.textContent =
              err.code === 1
                ? "Location permission denied. Search your city below."
                : "Could not read GPS position. Search your city below.";
          },
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
        );
      });
    }

    const presetList = document.getElementById("city-presets");
    if (presetList) {
      for (const preset of PRESET_CITIES) {
        const btn = el("button", { type: "button", class: "chip-btn", text: preset.name });
        btn.addEventListener("click", () => {
          selectCustomLocation(preset, "user-override");
          closeModal(cityModal);
        });
        presetList.appendChild(btn);
      }
    }

    const searchForm = document.getElementById("city-search-form");
    if (searchForm) {
      searchForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const q = searchInput.value.trim();
        if (q.length < 2) return;
        resultsBox.innerHTML = "";
        resultsBox.appendChild(el("div", { class: "status-note", text: "Searching cities…" }));

        try {
          const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
          const data = await res.json();
          resultsBox.innerHTML = "";
          if (!data.results || data.results.length === 0) {
            resultsBox.appendChild(el("div", { class: "status-note", text: "No matching cities found." }));
            return;
          }
          for (const item of data.results) {
            const btn = el("button", { type: "button", class: "city-result-btn" }, [
              el("span", { text: [item.name, item.region].filter(Boolean).join(", ") }),
              el("span", { class: "city-result-sub", text: `${item.country} · ${item.timezone}` }),
            ]);
            btn.addEventListener("click", () => {
              selectCustomLocation(item, "user-override");
              closeModal(cityModal);
            });
            resultsBox.appendChild(btn);
          }
        } catch {
          resultsBox.innerHTML = "";
          resultsBox.appendChild(el("div", { class: "status-note", text: "City lookup failed. Please try again." }));
        }
      });
    }

    const resetBtn = document.getElementById("reset-location-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        writeStorage(STORAGE_KEYS.location, null);
        state.isOverride = false;
        state.newsScope = "auto";
        state.activeLocation = state.edgeTelemetry?.location || null;
        resetBtn.hidden = true;
        updateEditionHeader();
        loadLocalizedSections();
      });
    }

    const newsScopeBtn = document.getElementById("news-scope-btn");
    if (newsScopeBtn) {
      newsScopeBtn.addEventListener("click", () => {
        const next = newsScopeBtn.getAttribute("data-next-scope");
        state.newsScope = next === "city" || next === "metro" ? next : "auto";
        loadNews();
      });
    }

    const refreshNewsBtn = document.getElementById("refresh-news-btn");
    if (refreshNewsBtn) {
      refreshNewsBtn.addEventListener("click", () => loadNews(true));
    }
  }

  function selectCustomLocation(cityObj, sourceType = "user-override") {
    state.isOverride = true;
    state.newsScope = "auto";
    state.activeLocation = {
      city: cityObj.name || cityObj.city,
      region: cityObj.region || "",
      regionCode: cityObj.regionCode || "",
      country: cityObj.country || "US",
      latitude: cityObj.latitude,
      longitude: cityObj.longitude,
      timezone: cityObj.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      source: sourceType,
    };
    writeStorage(STORAGE_KEYS.location, JSON.stringify(state.activeLocation));

    const resetBtn = document.getElementById("reset-location-btn");
    if (resetBtn) resetBtn.hidden = false;
    if (state.activeLocation.timezone) {
      startClock(state.activeLocation.timezone);
    }
    const coordsEl = document.getElementById("clock-coords");
    if (coordsEl) {
      coordsEl.textContent = `${state.activeLocation.latitude.toFixed(2)}°, ${state.activeLocation.longitude.toFixed(2)}°`;
    }
    updateEditionHeader();
    loadLocalizedSections();
  }

  function updateEditionHeader() {
    const loc = state.activeLocation;
    if (!loc) return;
    const place = [loc.city, loc.regionCode || loc.region].filter(Boolean).join(", ");
    const mastheadLoc = document.getElementById("masthead-location");
    if (mastheadLoc) mastheadLoc.textContent = place || "Local Edition";

    const clockKicker = document.getElementById("clock-city-kicker");
    if (clockKicker) clockKicker.textContent = `${loc.city} Local Time`;

    const sourceLabel =
      loc.source === "browser-gps"
        ? "Precise GPS (saved locally)"
        : loc.source === "user-override"
          ? "Saved city"
          : loc.source === "cloudflare-edge"
            ? "Approx. via IP"
            : "Local Default";
    const sourceEl = document.getElementById("masthead-source");
    if (sourceEl) sourceEl.textContent = sourceLabel;
  }

  /* ---------- Data Fetching ---------- */

  async function loadWeather() {
    if (!document.getElementById("weather-temp")) return;
    try {
      const res = await fetch(`/api/weather${locationQueryString(state.activeLocation)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      renderWeather(data);
    } catch {
      document.getElementById("weather-condition").textContent = "Weather temporarily unavailable";
      document.getElementById("weather-updated").textContent = "Retry shortly";
    }
  }

  async function loadSports() {
    if (!document.getElementById("sports-list")) return;
    try {
      const res = await fetch(`/api/sports${locationQueryString(state.activeLocation)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      renderSports(data);
    } catch {
      const container = document.getElementById("sports-list");
      container.innerHTML = "";
      container.appendChild(el("div", { class: "status-note", text: "Unable to reach scoreboard feed right now." }));
    }
  }

  async function loadNews(forceRefresh = false) {
    if (!document.getElementById("news-list")) return;
    const refreshBtn = document.getElementById("refresh-news-btn");
    if (forceRefresh && refreshBtn) {
      refreshBtn.disabled = true;
    }
    try {
      const baseQs = locationQueryString(state.activeLocation);
      const params = [];
      if (state.newsScope !== "auto") {
        params.push(`scope=${encodeURIComponent(state.newsScope)}`);
      }
      if (forceRefresh) {
        params.push("refresh=1");
      }
      const extraQs = params.length
        ? `${baseQs ? "&" : "?"}${params.join("&")}`
        : "";
      const res = await fetch(`/api/news${baseQs}${extraQs}`, {
        cache: forceRefresh ? "no-store" : "default",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      renderNews(data);
    } catch {
      const list = document.getElementById("news-list");
      list.innerHTML = "";
      list.appendChild(
        el("li", { class: "news-item" }, [
          el("div", { class: "status-note", text: "Unable to load local headlines right now." }),
        ])
      );
    } finally {
      if (forceRefresh && refreshBtn) {
        refreshBtn.disabled = false;
      }
    }
  }

  function loadLocalizedSections() {
    Promise.allSettled([loadWeather(), loadSports(), loadNews()]);
  }

  function restoreSavedLocation() {
    const raw = readStorage(STORAGE_KEYS.location);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed.city === "string" &&
        typeof parsed.latitude === "number" &&
        typeof parsed.longitude === "number"
      ) {
        state.isOverride = true;
        state.activeLocation = parsed;
        const resetBtn = document.getElementById("reset-location-btn");
        if (resetBtn) resetBtn.hidden = false;
        return true;
      }
    } catch {
      // Ignore malformed stored value
    }
    return false;
  }

  async function bootstrap() {
    initThemeAndUnits();
    initModals();
    initLiveBehaviorTracker();

    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    startClock(browserTz);

    const hasSavedLocation = restoreSavedLocation();

    try {
      const res = await fetch("/api/telemetry");
      if (res.ok) {
        const edgeData = await res.json();
        state.edgeTelemetry = edgeData;
        if (!hasSavedLocation) {
          state.activeLocation = edgeData.location;
        }

        const edgeNode = document.getElementById("utility-edge-node");
        const proto = document.getElementById("utility-protocol");
        if (edgeNode) edgeNode.textContent = `EDGE: ${edgeData.network.colo}`;
        if (proto) proto.textContent = `${edgeData.network.httpProtocol} · ${edgeData.network.tlsVersion}`;
        updateEditionHeader();
        populateTelemetryPanels(edgeData);
      } else {
        if (hasSavedLocation) updateEditionHeader();
        populateTelemetryPanels(null);
      }
    } catch {
      if (hasSavedLocation) updateEditionHeader();
      populateTelemetryPanels(null);
    }

    loadLocalizedSections();
  }

  bootstrap();
})();
