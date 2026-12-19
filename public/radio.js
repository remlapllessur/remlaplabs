(() => {
  "use strict";

  const STORAGE_KEYS = {
    theme: "remlaplabs_theme_v1",
    location: "remlaplabs_location_v1",
    library: "remlaplabs_radio_library_v1",
    prefs: "remlaplabs_radio_prefs_v1",
  };

  const QUICK_CITIES = [
    { name: "Naperville", region: "Illinois", regionCode: "IL", country: "US", latitude: 41.7508, longitude: -88.1535, timezone: "America/Chicago" },
    { name: "Chicago", region: "Illinois", regionCode: "IL", country: "US", latitude: 41.8781, longitude: -87.6298, timezone: "America/Chicago" },
    { name: "New York", region: "New York", regionCode: "NY", country: "US", latitude: 40.7128, longitude: -74.006, timezone: "America/New_York" },
    { name: "Los Angeles", region: "California", regionCode: "CA", country: "US", latitude: 34.0522, longitude: -118.2437, timezone: "America/Los_Angeles" },
    { name: "Austin", region: "Texas", regionCode: "TX", country: "US", latitude: 30.2672, longitude: -97.7431, timezone: "America/Chicago" },
    { name: "Seattle", region: "Washington", regionCode: "WA", country: "US", latitude: 47.6062, longitude: -122.3321, timezone: "America/Los_Angeles" },
    { name: "London", region: "England", regionCode: "", country: "GB", latitude: 51.5072, longitude: -0.1276, timezone: "Europe/London" },
    { name: "Tokyo", region: "Tokyo", regionCode: "", country: "JP", latitude: 35.6762, longitude: 139.6503, timezone: "Asia/Tokyo" },
  ];

  const GENRE_CHIPS = [
    { label: "Top Global", tag: "", mode: "top" },
    { label: "Trending", tag: "", mode: "trending" },
    { label: "News & Talk", tag: "news" },
    { label: "Public Radio", tag: "public radio" },
    { label: "Jazz", tag: "jazz" },
    { label: "Classic Rock", tag: "classic rock" },
    { label: "Indie", tag: "indie" },
    { label: "Classical", tag: "classical" },
    { label: "Lo-Fi & Chill", tag: "chillout" },
    { label: "Electronic", tag: "electronic" },
    { label: "Sports", tag: "sports" },
    { label: "Hip-Hop", tag: "hiphop" },
    { label: "Country", tag: "country" },
    { label: "Classic Country", tag: "classic country" },
    { label: "Americana", tag: "americana" },
    { label: "80s", tag: "80s" },
    { label: "Blues", tag: "blues" },
  ];

  const ART_PALETTES = [
    ["#b83d1b", "#6f2210"],
    ["#125d47", "#0b3629"],
    ["#1a4778", "#0e2948"],
    ["#8f530d", "#512d05"],
    ["#5b3275", "#321844"],
    ["#27536b", "#132d3c"],
    ["#8c2d52", "#4e152c"],
    ["#3e5b27", "#213313"],
  ];

  const RECONNECT_BACKOFF_MS = [1000, 2000, 3500, 6000, 10000];

  /* ---------- Application State ---------- */

  const state = {
    theme: "light",
    location: null,
    isLocationOverride: false,
    library: {
      playlists: [{ id: "default", name: "My Stations", stations: [] }],
      activePlaylistId: "default",
      recent: [],
    },
    prefs: {
      volume: 85,
      muted: false,
      lastStationId: null,
    },
    localStations: [],
    exploreStations: [],
    exploreState: {
      query: "",
      tag: "",
      country: "",
      order: "clickcount",
      mode: "top",
      offset: 0,
      hasMore: false,
      loadedOnce: false,
    },
    activeExplorerTab: "local",
    mobileView: "playlist",
    currentStation: null,
    playbackState: "idle", // idle | buffering | playing | reconnecting | paused | error
    transportMode: "direct", // direct | hls | relay
    healCount: 0,
    nowPlaying: null,
    sleepEndsAt: null,
    sleepInterval: null,
    deckVisible: true,
    pendingSharedImport: null,
    driveModeOpen: false,
    wakeLock: null,
    countriesLoaded: false,
  };

  /* ---------- Safe Storage & DOM Helpers ---------- */

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch {
      // Storage blocked
    }
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (key === "class") node.className = val;
      else if (key === "text") node.textContent = val;
      else if (val !== null && val !== undefined) node.setAttribute(key, String(val));
    }
    for (const child of children) {
      if (typeof child === "string") node.appendChild(document.createTextNode(child));
      else if (child) node.appendChild(child);
    }
    return node;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function stationGradient(name) {
    const [c1, c2] = ART_PALETTES[hashString(name || "FM") % ART_PALETTES.length];
    return `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`;
  }

  function stationMonogram(name) {
    const cleaned = (name || "FM").replace(/[^a-zA-Z0-9\s]/g, " ").trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "FM";
    if (parts[0].length <= 4 && /^[A-Z0-9]+$/.test(parts[0])) return parts[0].slice(0, 4);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return parts[0].slice(0, 3).toUpperCase();
  }

  function formatStationLocation(st) {
    const parts = [];
    if (st.state) parts.push(st.state);
    if (st.countryCode) parts.push(st.countryCode);
    else if (st.country) parts.push(st.country);
    return parts.join(", ") || "Worldwide";
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function compactStation(st) {
    return {
      id: st.id || st.streamUrl,
      name: String(st.name || "Radio Station").slice(0, 120),
      streamUrl: String(st.streamUrl || ""),
      homepage: st.homepage || null,
      favicon: st.favicon || null,
      country: st.country || "",
      countryCode: st.countryCode || "",
      state: st.state || "",
      tags: Array.isArray(st.tags) ? st.tags.slice(0, 4) : [],
      codec: st.codec || "MP3",
      bitrate: Number(st.bitrate) || 0,
      hls: Boolean(st.hls),
      isHttps: Boolean(st.streamUrl && st.streamUrl.startsWith("https://")),
      distanceMiles: typeof st.distanceMiles === "number" ? st.distanceMiles : null,
    };
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById("radio-toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2800);
  }

  /* ---------- Library & Persistence ---------- */

  function getActivePlaylist() {
    let pl = state.library.playlists.find((p) => p.id === state.library.activePlaylistId);
    if (!pl) {
      pl = state.library.playlists[0];
      if (!pl) {
        pl = { id: "default", name: "My Stations", stations: [] };
        state.library.playlists = [pl];
      }
      state.library.activePlaylistId = pl.id;
    }
    return pl;
  }

  function persistLibrary() {
    writeStorage(STORAGE_KEYS.library, JSON.stringify(state.library));
  }

  function persistPrefs() {
    writeStorage(STORAGE_KEYS.prefs, JSON.stringify(state.prefs));
  }

  function loadPersistedState() {
    const rawLib = readStorage(STORAGE_KEYS.library);
    if (rawLib) {
      try {
        const parsed = JSON.parse(rawLib);
        if (parsed && Array.isArray(parsed.playlists) && parsed.playlists.length > 0) {
          state.library.playlists = parsed.playlists.map((p) => ({
            id: String(p.id || `pl_${Date.now()}`),
            name: String(p.name || "Playlist").slice(0, 40),
            stations: Array.isArray(p.stations)
              ? p.stations.filter((s) => s && s.streamUrl).map(compactStation)
              : [],
          }));
          state.library.activePlaylistId =
            parsed.activePlaylistId || state.library.playlists[0].id;
          state.library.recent = Array.isArray(parsed.recent)
            ? parsed.recent.filter((s) => s && s.streamUrl).map(compactStation).slice(0, 10)
            : [];
        }
      } catch {
        // Use defaults
      }
    }

    const rawPrefs = readStorage(STORAGE_KEYS.prefs);
    if (rawPrefs) {
      try {
        const p = JSON.parse(rawPrefs);
        if (typeof p.volume === "number") {
          state.prefs.volume = Math.max(0, Math.min(100, Math.round(p.volume)));
        }
        if (typeof p.muted === "boolean") state.prefs.muted = p.muted;
        if (typeof p.lastStationId === "string") state.prefs.lastStationId = p.lastStationId;
      } catch {
        // Use defaults
      }
    }
  }

  function isStationInActivePlaylist(stationId) {
    const pl = getActivePlaylist();
    return pl.stations.some((s) => s.id === stationId);
  }

  function toggleStationInActivePlaylist(station) {
    const pl = getActivePlaylist();
    const idx = pl.stations.findIndex((s) => s.id === station.id);
    if (idx >= 0) {
      pl.stations.splice(idx, 1);
      persistLibrary();
      renderPlaylistUI();
      syncSavedButtons();
      updateDeckMetaUI();
      showToast(`Removed "${station.name}" from ${pl.name}`);
      return false;
    } else {
      pl.stations.push(compactStation(station));
      persistLibrary();
      renderPlaylistUI();
      syncSavedButtons();
      updateDeckMetaUI();
      showToast(`Saved "${station.name}" to ${pl.name}`);
      return true;
    }
  }

  function recordRecentStation(station) {
    const clean = compactStation(station);
    state.library.recent = [
      clean,
      ...state.library.recent.filter((s) => s.id !== clean.id),
    ].slice(0, 10);
    state.prefs.lastStationId = clean.id;
    persistLibrary();
    persistPrefs();
    renderRecentList();
  }

  /* ---------- Auto-Healing Live Stream Engine ---------- */

  class RadioStreamEngine {
    constructor(audioEl) {
      this.audio = audioEl;
      this.hls = null;
      this.station = null;
      this.wantPlaying = false;
      this.useRelay = false;
      this.retryAttempt = 0;
      this.retryTimer = null;
      this.watchdogTimer = null;
      this.uptimeTimer = null;
      this.nowPlayingTimer = null;
      this.vuTimer = null;
      this.lastCurrentTime = 0;
      this.lastAdvanceAt = 0;
      this.playStartedAt = 0;
      this.sessionId = 0;

      this.bindAudioEvents();
      this.bindMediaSession();
    }

    setVolume(pct, muted) {
      this.audio.volume = Math.max(0, Math.min(1, pct / 100));
      this.audio.muted = Boolean(muted);
    }

    bindAudioEvents() {
      const a = this.audio;

      a.addEventListener("playing", () => {
        if (!this.wantPlaying || !this.station) return;
        this.retryAttempt = 0;
        this.lastCurrentTime = a.currentTime || 0;
        this.lastAdvanceAt = Date.now();
        if (!this.playStartedAt) this.playStartedAt = Date.now();
        this.setState("playing");
        this.hideError();
        if (this.connectTimer) {
          clearTimeout(this.connectTimer);
          this.connectTimer = null;
        }
        this.startWatchdog();
        this.startUptime();
        this.startVuAnimation();
        this.startNowPlayingPolling();
        this.updateMediaSessionState("playing");
      });

      a.addEventListener("waiting", () => {
        if (!this.wantPlaying || !this.station) return;
        if (state.playbackState === "playing") {
          this.setState("buffering");
        }
      });

      a.addEventListener("stalled", () => {
        if (!this.wantPlaying || !this.station) return;
        if (state.playbackState === "playing") {
          this.setState("buffering");
        }
      });

      a.addEventListener("pause", () => {
        if (!this.wantPlaying) {
          this.stopTimers();
          this.setState("paused");
          this.updateMediaSessionState("paused");
        }
      });

      a.addEventListener("ended", () => {
        // Live radio streams should never end — recover cleanly to live edge
        if (this.wantPlaying && this.station) {
          this.scheduleAutoHeal("Stream closed unexpectedly");
        }
      });

      a.addEventListener("error", () => {
        if (!this.wantPlaying || !this.station) return;
        // If direct HTTPS failed on first try, try Worker relay once (handles .pls/.m3u/CORS/cert quirks)
        if (!this.useRelay && !this.station.hls) {
          this.useRelay = true;
          this.connectStream(true);
          return;
        }
        this.scheduleAutoHeal("Audio stream interrupted");
      });
    }

    bindMediaSession() {
      if (!("mediaSession" in navigator)) return;
      const safeHandle = (action, fn) => {
        try {
          navigator.mediaSession.setActionHandler(action, fn);
        } catch {
          // Action not supported by browser
        }
      };

      safeHandle("play", () => this.resumeOrStart());
      safeHandle("pause", () => this.pause());
      safeHandle("stop", () => this.pause());
      safeHandle("previoustrack", () => cycleStation(-1));
      safeHandle("nexttrack", () => cycleStation(1));
    }

    updateMediaSessionMetadata() {
      if (!("mediaSession" in navigator) || !this.station) return;
      const st = this.station;
      const np = state.nowPlaying;
      const title = np?.track || np?.streamTitle || st.name;
      const artist = np?.artist || (np?.streamTitle ? st.name : formatStationLocation(st));
      const album = np?.streamTitle ? st.name : "Radio Friendly Channel Shifter";

      const artwork = st.favicon
        ? [{ src: st.favicon, sizes: "256x256" }]
        : [{ src: `${window.location.origin}/radio-icon.svg`, sizes: "512x512", type: "image/svg+xml" }];

      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album,
          artwork,
        });
      } catch {
        // Ignore browser MediaMetadata quirks
      }
    }

    updateMediaSessionState(playbackState) {
      if (!("mediaSession" in navigator)) return;
      try {
        navigator.mediaSession.playbackState = playbackState;
      } catch {
        // Ignore
      }
    }

    setState(next) {
      state.playbackState = next;
      updateDeckStatusUI();
    }

    hideError() {
      const errBar = document.getElementById("deck-error-bar");
      if (errBar) errBar.hidden = true;
    }

    showError(message) {
      const errBar = document.getElementById("deck-error-bar");
      const errText = document.getElementById("deck-error-text");
      if (errText) errText.textContent = message;
      if (errBar) errBar.hidden = false;
    }

    teardownTransport() {
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      if (this.connectTimer) {
        clearTimeout(this.connectTimer);
        this.connectTimer = null;
      }
      if (this.hls) {
        try {
          this.hls.destroy();
        } catch {
          // Ignore
        }
        this.hls = null;
      }
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }

    stopTimers() {
      if (this.watchdogTimer) {
        clearInterval(this.watchdogTimer);
        this.watchdogTimer = null;
      }
      if (this.uptimeTimer) {
        clearInterval(this.uptimeTimer);
        this.uptimeTimer = null;
      }
      if (this.nowPlayingTimer) {
        clearInterval(this.nowPlayingTimer);
        this.nowPlayingTimer = null;
      }
      if (this.vuTimer) {
        clearInterval(this.vuTimer);
        this.vuTimer = null;
      }
      resetVuBars();
    }

    getDirectPlayableUrl(rawUrl) {
      try {
        const u = new URL(rawUrl);
        if (u.protocol === "https:") return u.toString();
        if (u.protocol === "http:") {
          // On HTTPS pages, try upgrading standard-port http:// streams directly to https:// first
          // (fixes Abacast/Amperwave/Audacy stations like WSCR with zero proxy overhead)
          if (window.location.protocol === "https:") {
            if (!u.port || u.port === "80") {
              u.protocol = "https:";
              u.port = "";
              return u.toString();
            }
            return null;
          }
          return u.toString();
        }
      } catch {
        return null;
      }
      return null;
    }

    buildStreamUrl(cacheBust) {
      const st = this.station;
      const directCandidate = this.getDirectPlayableUrl(st.streamUrl);
      const needsRelay = this.useRelay || !directCandidate;

      if (needsRelay) {
        state.transportMode = "relay";
        const relayUrl = new URL("/api/radio/stream", window.location.origin);
        relayUrl.searchParams.set("url", st.streamUrl);
        if (cacheBust) relayUrl.searchParams.set("_rl", String(Date.now()));
        return relayUrl.toString();
      }

      state.transportMode = st.hls ? "hls" : "direct";
      if (!cacheBust) return directCandidate;

      try {
        const u = new URL(directCandidate);
        u.searchParams.set("_rl", String(Date.now()));
        return u.toString();
      } catch {
        return directCandidate;
      }
    }

    tune(station, autoplay = true) {
      if (!station || !station.streamUrl) return;
      this.sessionId += 1;
      this.stopTimers();
      this.teardownTransport();

      this.station = compactStation(station);
      state.currentStation = this.station;
      state.nowPlaying = null;
      state.healCount = 0;
      this.retryAttempt = 0;
      this.playStartedAt = 0;
      this.useRelay = !this.getDirectPlayableUrl(this.station.streamUrl);

      recordRecentStation(this.station);
      updateDeckMetaUI();
      renderPlaylistUI();
      syncPlayingCards();
      this.updateMediaSessionMetadata();
      this.hideError();

      if (autoplay) {
        this.wantPlaying = true;
        this.connectStream(false);
      } else {
        this.wantPlaying = false;
        this.setState("idle");
      }
    }

    connectStream(cacheBust) {
      if (!this.station) return;
      const mySession = this.sessionId;
      this.teardownTransport();
      this.setState(this.retryAttempt > 0 ? "reconnecting" : "buffering");

      const streamSrc = this.buildStreamUrl(cacheBust);
      updateDeckStatusUI();

      // Guard against silent port-443 blackholes on legacy HTTP stations by falling back promptly
      this.connectTimer = setTimeout(() => {
        this.connectTimer = null;
        if (mySession !== this.sessionId || !this.wantPlaying || state.playbackState === "playing") {
          return;
        }
        if (!this.useRelay && !this.station.hls) {
          this.useRelay = true;
          this.connectStream(true);
          return;
        }
        this.scheduleAutoHeal("Connection timed out");
      }, this.useRelay ? 9000 : 5500);

      // HLS (.m3u8) live-edge playback via hls.js when supported
      if (this.station.hls && window.Hls && window.Hls.isSupported() && !this.useRelay) {
        const hls = new window.Hls({
          enableWorker: true,
          lowLatencyMode: false,
          liveSyncDurationCount: 3,
          liveMaxLatencyDurationCount: 8,
          backBufferLength: 10,
          maxBufferLength: 20,
          maxMaxBufferLength: 30,
          fragLoadingMaxRetry: 4,
          manifestLoadingMaxRetry: 3,
        });
        this.hls = hls;

        hls.on(window.Hls.Events.ERROR, (_evt, data) => {
          if (mySession !== this.sessionId || !this.wantPlaying) return;
          if (!data.fatal) return;
          if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }
          this.scheduleAutoHeal("HLS live stream interrupted");
        });

        hls.loadSource(streamSrc);
        hls.attachMedia(this.audio);
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          if (mySession !== this.sessionId || !this.wantPlaying) return;
          this.audio.play().catch((err) => this.handlePlayRejection(err, mySession));
        });
        return;
      }

      // Standard direct audio or Cloudflare Worker relay stream
      this.audio.src = streamSrc;
      this.audio.load();
      this.audio.play().catch((err) => this.handlePlayRejection(err, mySession));
    }

    handlePlayRejection(err, mySession) {
      if (mySession !== this.sessionId || !this.wantPlaying) return;
      if (err && err.name === "NotAllowedError") {
        this.wantPlaying = false;
        this.setState("paused");
        showToast("Tap Play to start audio");
        return;
      }
      if (err && err.name === "AbortError") return;
      // If direct playback (or HTTPS auto-upgrade) failed, fall back cleanly to Worker relay
      if (!this.useRelay && !this.station.hls) {
        this.useRelay = true;
        this.connectStream(true);
        return;
      }
      this.scheduleAutoHeal("Could not start audio playback");
    }

    startWatchdog() {
      if (this.watchdogTimer) clearInterval(this.watchdogTimer);
      this.lastCurrentTime = this.audio.currentTime || 0;
      this.lastAdvanceAt = Date.now();

      this.watchdogTimer = setInterval(() => {
        if (!this.wantPlaying || !this.station) return;
        const now = Date.now();
        const cur = this.audio.currentTime || 0;

        // Detect backward buffer skip (classic Icecast/Triode bug)
        if (cur < this.lastCurrentTime - 0.45 && this.lastCurrentTime > 1.5) {
          this.scheduleAutoHeal("Detected buffer skip — resyncing live edge");
          return;
        }

        if (cur > this.lastCurrentTime + 0.05) {
          this.lastCurrentTime = cur;
          this.lastAdvanceAt = now;
          if (state.playbackState !== "playing") {
            this.setState("playing");
          }
          return;
        }

        // Silent stall for > 6.5s while supposed to be playing -> auto-heal cleanly
        if (now - this.lastAdvanceAt >= 6500) {
          this.scheduleAutoHeal("Stream stalled — reconnecting to live edge");
        }
      }, 1500);
    }

    scheduleAutoHeal(reason) {
      if (!this.wantPlaying || !this.station) return;
      if (this.retryTimer) return;

      if (this.retryAttempt >= RECONNECT_BACKOFF_MS.length) {
        this.wantPlaying = false;
        this.stopTimers();
        this.teardownTransport();
        this.setState("error");
        this.showError(
          `Unable to maintain stream for "${this.station.name}" (${reason}). Try Retry or skip to the next station.`
        );
        return;
      }

      const delayMs = RECONNECT_BACKOFF_MS[this.retryAttempt];
      this.retryAttempt += 1;
      state.healCount += 1;
      this.stopTimers();
      this.setState("reconnecting");
      this.startVuAnimation();

      const mySession = this.sessionId;
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (mySession !== this.sessionId || !this.wantPlaying) return;
        this.connectStream(true);
      }, delayMs);
    }

    resyncLiveEdge() {
      if (!this.station) return;
      this.wantPlaying = true;
      this.retryAttempt = 0;
      showToast("Resyncing to live broadcast edge…");
      this.connectStream(true);
    }

    pause() {
      this.wantPlaying = false;
      this.stopTimers();
      this.teardownTransport();
      this.setState("paused");
      this.updateMediaSessionState("paused");
    }

    resumeOrStart() {
      if (!this.station) {
        const fallback = pickInitialStation();
        if (fallback) {
          this.tune(fallback, true);
        } else {
          showToast("Pick a station below to start listening");
        }
        return;
      }
      this.wantPlaying = true;
      this.retryAttempt = 0;
      this.hideError();
      this.connectStream(true);
    }

    togglePlay() {
      if (
        state.playbackState === "playing" ||
        state.playbackState === "buffering" ||
        state.playbackState === "reconnecting"
      ) {
        this.pause();
      } else {
        this.resumeOrStart();
      }
    }

    startUptime() {
      if (this.uptimeTimer) clearInterval(this.uptimeTimer);
      const uptimeEl = document.getElementById("deck-uptime");
      if (uptimeEl) uptimeEl.hidden = false;

      const renderTick = () => {
        if (!uptimeEl || !this.playStartedAt) return;
        const elapsed = (Date.now() - this.playStartedAt) / 1000;
        uptimeEl.textContent = `LIVE ${formatDuration(elapsed)}`;
      };
      renderTick();
      this.uptimeTimer = setInterval(renderTick, 1000);
    }

    startVuAnimation() {
      if (this.vuTimer) clearInterval(this.vuTimer);
      const bars = Array.from(document.querySelectorAll("#vu-bars .vu-bar"));
      if (bars.length === 0) return;
      let phase = 0;

      this.vuTimer = setInterval(() => {
        phase += 1;
        if (state.playbackState === "playing") {
          const level = 7 + Math.floor(Math.random() * 10);
          bars.forEach((bar, i) => {
            const wave = Math.sin(phase * 0.65 + i * 0.55) * 26;
            const height = i < level ? Math.max(24, Math.min(100, 56 + wave + Math.random() * 22)) : 18;
            bar.style.height = `${Math.round(height)}%`;
            bar.classList.toggle("is-lit", i < level);
            bar.classList.toggle("is-peak", i >= 14 && i < level);
          });
        } else if (
          state.playbackState === "buffering" ||
          state.playbackState === "reconnecting"
        ) {
          const sweep = phase % bars.length;
          bars.forEach((bar, i) => {
            const dist = Math.abs(i - sweep);
            const lit = dist <= 2;
            bar.style.height = lit ? `${72 - dist * 18}%` : "18%";
            bar.classList.toggle("is-lit", lit);
            bar.classList.remove("is-peak");
          });
        } else {
          resetVuBars();
        }
      }, 150);
    }

    startNowPlayingPolling() {
      if (this.nowPlayingTimer) clearInterval(this.nowPlayingTimer);
      this.fetchNowPlaying();
      this.nowPlayingTimer = setInterval(() => {
        if (document.hidden || state.playbackState !== "playing") return;
        this.fetchNowPlaying();
      }, 22000);
    }

    async fetchNowPlaying() {
      const st = this.station;
      if (!st || st.hls) return;
      const mySession = this.sessionId;
      try {
        const res = await fetch(`/api/radio/now-playing?url=${encodeURIComponent(st.streamUrl)}`);
        if (!res.ok || mySession !== this.sessionId) return;
        const data = await res.json();
        if (mySession !== this.sessionId) return;
        state.nowPlaying = data;
        updateNowPlayingReadout();
        this.updateMediaSessionMetadata();
      } catch {
        // Non-critical metadata failure
      }
    }
  }

  function resetVuBars() {
    document.querySelectorAll("#vu-bars .vu-bar").forEach((bar) => {
      bar.style.height = "18%";
      bar.classList.remove("is-lit", "is-peak");
    });
  }

  const engine = new RadioStreamEngine(document.getElementById("radio-audio"));

  /* ---------- Cycling Prev / Next ---------- */

  function getActiveCycleList() {
    const pl = getActivePlaylist();
    if (pl.stations.length > 0) {
      return { list: pl.stations, label: pl.name };
    }
    if (state.activeExplorerTab === "explore" && state.exploreStations.length > 0) {
      return { list: state.exploreStations, label: "Global Directory" };
    }
    if (state.localStations.length > 0) {
      return { list: state.localStations, label: "Local Dial" };
    }
    return { list: [], label: pl.name };
  }

  function pickInitialStation() {
    const { list } = getActiveCycleList();
    if (state.prefs.lastStationId) {
      const found =
        list.find((s) => s.id === state.prefs.lastStationId) ||
        state.library.recent.find((s) => s.id === state.prefs.lastStationId);
      if (found) return found;
    }
    return list[0] || null;
  }

  function cycleStation(direction) {
    const { list } = getActiveCycleList();
    if (list.length === 0) {
      showToast("Add stations to your playlist or load local stations first");
      return;
    }

    const curId = state.currentStation?.id;
    const curIdx = curId ? list.findIndex((s) => s.id === curId) : -1;

    let nextIdx;
    if (curIdx === -1) {
      nextIdx = direction > 0 ? 0 : list.length - 1;
    } else {
      nextIdx = (curIdx + direction + list.length) % list.length;
    }

    engine.tune(list[nextIdx], true);
  }

  /* ---------- Deck & Mini-Dock UI Updates ---------- */

  function updateDeckMetaUI() {
    const st = state.currentStation;
    const nameEl = document.getElementById("deck-station-name");
    const metaEl = document.getElementById("deck-station-meta");
    const artImg = document.getElementById("deck-art-img");
    const artFallback = document.getElementById("deck-art-fallback");
    const saveBtn = document.getElementById("btn-save-current");
    const posPill = document.getElementById("deck-position-pill");
    const resyncBtn = document.getElementById("deck-resync-btn");
    const upNextText = document.getElementById("deck-up-next-text");

    const miniArt = document.getElementById("mini-dock-art");
    const miniStation = document.getElementById("mini-dock-station");

    if (!st) {
      nameEl.textContent = "Pick a station to tune in";
      metaEl.textContent = "Local & global streams · Zero backward skips";
      artImg.hidden = true;
      artFallback.hidden = false;
      artFallback.textContent = "FM";
      artFallback.style.background = stationGradient("Remlap Radio");
      saveBtn.disabled = true;
      saveBtn.classList.remove("is-saved");
      posPill.hidden = true;
      resyncBtn.hidden = true;
      updateUpNextLine();
      return;
    }

    nameEl.textContent = st.name;
    const tagsStr = st.tags && st.tags.length > 0 ? ` · ${st.tags.slice(0, 3).join(", ")}` : "";
    const distStr = typeof st.distanceMiles === "number" ? ` · ${st.distanceMiles} mi` : "";
    metaEl.textContent = `${formatStationLocation(st)}${distStr}${tagsStr}`;

    artFallback.textContent = stationMonogram(st.name);
    artFallback.style.background = stationGradient(st.name);

    if (st.favicon) {
      artImg.src = st.favicon;
      artImg.alt = `${st.name} logo`;
      artImg.hidden = false;
      artFallback.hidden = true;
      artImg.onerror = () => {
        artImg.hidden = true;
        artFallback.hidden = false;
      };
    } else {
      artImg.hidden = true;
      artFallback.hidden = false;
    }

    // Mini dock artwork & station
    if (miniStation) miniStation.textContent = st.name;
    if (miniArt) {
      miniArt.innerHTML = "";
      miniArt.style.background = stationGradient(st.name);
      if (st.favicon) {
        const img = el("img", { src: st.favicon, alt: "" });
        img.onerror = () => {
          miniArt.textContent = stationMonogram(st.name);
        };
        miniArt.appendChild(img);
      } else {
        miniArt.textContent = stationMonogram(st.name);
      }
    }

    saveBtn.disabled = false;
    const saved = isStationInActivePlaylist(st.id);
    saveBtn.classList.toggle("is-saved", saved);
    saveBtn.setAttribute(
      "aria-label",
      saved ? "Remove current station from playlist" : "Save current station to playlist"
    );
    resyncBtn.hidden = false;

    const { list } = getActiveCycleList();
    const idx = list.findIndex((s) => s.id === st.id);
    if (idx >= 0 && list.length > 0) {
      posPill.textContent = `${idx + 1} / ${list.length}`;
      posPill.hidden = false;
    } else {
      posPill.hidden = true;
    }

    updateNowPlayingReadout();
    updateUpNextLine();
    updateMiniDockVisibility();
  }

  function updateUpNextLine() {
    const upNextText = document.getElementById("deck-up-next-text");
    if (!upNextText) return;
    const { list, label } = getActiveCycleList();
    if (list.length === 0) {
      upNextText.textContent = "Add stations to your playlist to cycle with Prev & Next.";
      return;
    }
    const curIdx = state.currentStation
      ? list.findIndex((s) => s.id === state.currentStation.id)
      : -1;
    const nextIdx = curIdx >= 0 ? (curIdx + 1) % list.length : 0;
    const nextStation = list[nextIdx];
    upNextText.textContent = `${label} (${list.length}) · Next up: ${nextStation.name}`;
  }

  function updateNowPlayingReadout() {
    const trackText = document.getElementById("deck-track-text");
    const trackLabel = document.getElementById("deck-track-label");
    const miniTrack = document.getElementById("mini-dock-track");
    const st = state.currentStation;

    if (!st) {
      trackLabel.textContent = "NOW PLAYING";
      trackText.textContent =
        "Choose a local station below, search 45,000+ worldwide broadcasters, or hit Play.";
      if (miniTrack) miniTrack.textContent = "Standby";
      document.title = "Radio Friendly Channel Shifter — Remlap Labs";
      return;
    }

    const np = state.nowPlaying;
    const driveTrackEl = document.getElementById("drive-track-title");
    if (np?.streamTitle) {
      trackLabel.textContent = "NOW PLAYING";
      trackText.textContent = np.streamTitle;
      if (miniTrack) miniTrack.textContent = np.streamTitle;
      if (driveTrackEl) driveTrackEl.textContent = np.streamTitle;
      document.title = `${np.streamTitle} · ${st.name} — Radio Friendly Channel Shifter`;
    } else {
      trackLabel.textContent = state.playbackState === "playing" ? "LIVE BROADCAST" : "STATION";
      const fallbackInfo = [
        np?.stationName && np.stationName !== st.name ? np.stationName : null,
        np?.genre || (st.tags.length > 0 ? st.tags.slice(0, 3).join(" · ") : null),
        formatStationLocation(st),
      ]
        .filter(Boolean)
        .join(" — ");
      trackText.textContent = fallbackInfo || st.name;
      if (miniTrack) {
        miniTrack.textContent =
          state.playbackState === "playing"
            ? `On Air · ${formatStationLocation(st)}`
            : state.playbackState.toUpperCase();
      }
      if (driveTrackEl) {
        driveTrackEl.textContent =
          state.playbackState === "playing"
            ? `Live Broadcast · ${formatStationLocation(st)}`
            : formatStationLocation(st);
      }
      document.title =
        state.playbackState === "playing"
          ? `▶ ${st.name} — Radio Friendly Channel Shifter`
          : "Radio Friendly Channel Shifter — Remlap Labs";
    }
  }

  function updateDeckStatusUI() {
    const deck = document.getElementById("radio-deck");
    const mini = document.getElementById("mini-dock");
    const pill = document.getElementById("deck-status-pill");
    const techPill = document.getElementById("deck-tech-pill");
    const healthLabel = document.getElementById("signal-health-label");

    const s = state.playbackState;
    if (deck) deck.setAttribute("data-state", s);
    if (mini) mini.setAttribute("data-state", s);
    if (pill) pill.setAttribute("data-state", s);

    const statusLabels = {
      idle: "STANDBY",
      buffering: "TUNING…",
      playing: "ON AIR · LIVE",
      reconnecting: `RECONNECTING (${engine.retryAttempt}/${RECONNECT_BACKOFF_MS.length})`,
      paused: "PAUSED",
      error: "SIGNAL LOST",
    };
    if (pill) pill.textContent = statusLabels[s] || "STANDBY";

    const st = state.currentStation;
    if (st && techPill) {
      const br = state.nowPlaying?.bitrate || st.bitrate;
      const codec = st.hls ? "HLS" : st.codec || "AUDIO";
      const modeTag =
        state.transportMode === "relay"
          ? "HTTPS RELAY"
          : state.transportMode === "hls"
            ? "HLS LIVE EDGE"
            : "DIRECT";
      techPill.textContent = `${br ? `${br} KBPS · ` : ""}${codec} · ${modeTag}`;
    } else if (techPill) {
      techPill.textContent = "READY TO TUNE";
    }

    if (healthLabel) {
      if (s === "playing") {
        healthLabel.textContent =
          state.healCount > 0 ? `LOCKED · HEALED ${state.healCount}×` : "LIVE EDGE LOCKED";
      } else if (s === "reconnecting") {
        healthLabel.textContent = "AUTO-HEALING STREAM…";
      } else if (s === "buffering") {
        healthLabel.textContent = "ACQUIRING SIGNAL…";
      } else if (s === "error") {
        healthLabel.textContent = "STREAM UNREACHABLE";
      } else {
        healthLabel.textContent = "AUTO-HEAL READY";
      }
    }

    updateNowPlayingReadout();
    syncPlayingCards();
    updateMiniDockVisibility();
    syncDriveModeUI();
  }

  function updateMiniDockVisibility() {
    const mini = document.getElementById("mini-dock");
    if (!mini) return;
    if (state.driveModeOpen) {
      mini.hidden = true;
      return;
    }
    const isMobile = window.innerWidth <= 960;
    const hasStation = Boolean(state.currentStation);
    mini.hidden = !(hasStation && (isMobile || !state.deckVisible));
  }

  /* ---------- CarPlay-Style Driving Mode ---------- */

  async function requestDriveWakeLock() {
    const badge = document.getElementById("drive-wakelock-pill");
    if (!("wakeLock" in navigator) || !state.driveModeOpen) return;
    try {
      state.wakeLock = await navigator.wakeLock.request("screen");
      if (badge) badge.hidden = false;
      state.wakeLock.addEventListener("release", () => {
        if (badge) badge.hidden = true;
      });
    } catch {
      if (badge) badge.hidden = true;
    }
  }

  function releaseDriveWakeLock() {
    const badge = document.getElementById("drive-wakelock-pill");
    if (badge) badge.hidden = true;
    if (state.wakeLock) {
      state.wakeLock.release().catch(() => undefined);
      state.wakeLock = null;
    }
  }

  function syncDriveModeUI() {
    if (!state.driveModeOpen) return;
    const overlay = document.getElementById("drive-mode-overlay");
    const statusPill = document.getElementById("drive-status-pill");
    const posPill = document.getElementById("drive-pos-pill");
    const artImg = document.getElementById("drive-art-img");
    const artFallback = document.getElementById("drive-art-fallback");
    const nameEl = document.getElementById("drive-station-name");
    const trackEl = document.getElementById("drive-track-title");
    const subEl = document.getElementById("drive-station-sub");

    const s = state.playbackState;
    if (overlay) overlay.setAttribute("data-state", s);
    if (statusPill) {
      statusPill.setAttribute("data-state", s);
      const labels = {
        idle: "STANDBY",
        buffering: "TUNING…",
        playing: "ON AIR · LIVE",
        reconnecting: `RECONNECTING (${engine.retryAttempt}/${RECONNECT_BACKOFF_MS.length})`,
        paused: "PAUSED",
        error: "SIGNAL LOST",
      };
      statusPill.textContent = labels[s] || "STANDBY";
    }

    const st = state.currentStation;
    if (!st) {
      if (nameEl) nameEl.textContent = "Pick a station";
      if (trackEl) trackEl.textContent = "Tap Play or choose a preset below";
      if (subEl) subEl.textContent = "Swipe left or right to shift channels";
      if (artImg) artImg.hidden = true;
      if (artFallback) {
        artFallback.hidden = false;
        artFallback.textContent = "FM";
        artFallback.style.background = stationGradient("Channel Shifter");
      }
      if (posPill) posPill.hidden = true;
    } else {
      if (nameEl) nameEl.textContent = st.name;
      const np = state.nowPlaying;
      if (trackEl) {
        trackEl.textContent =
          np?.streamTitle ||
          (s === "playing" ? `Live Broadcast · ${formatStationLocation(st)}` : formatStationLocation(st));
      }
      if (subEl) {
        const br = np?.bitrate || st.bitrate;
        const details = [
          formatStationLocation(st),
          br ? `${br} kbps` : null,
          st.hls ? "HLS" : st.codec || null,
          "Swipe ← / → to shift",
        ].filter(Boolean);
        subEl.textContent = details.join(" · ");
      }
      if (artFallback) {
        artFallback.textContent = stationMonogram(st.name);
        artFallback.style.background = stationGradient(st.name);
      }
      if (st.favicon && artImg && artFallback) {
        artImg.src = st.favicon;
        artImg.alt = `${st.name} logo`;
        artImg.hidden = false;
        artFallback.hidden = true;
        artImg.onerror = () => {
          artImg.hidden = true;
          artFallback.hidden = false;
        };
      } else if (artImg && artFallback) {
        artImg.hidden = true;
        artFallback.hidden = false;
      }

      const { list } = getActiveCycleList();
      const idx = list.findIndex((item) => item.id === st.id);
      if (posPill) {
        if (idx >= 0 && list.length > 0) {
          posPill.textContent = `${idx + 1} / ${list.length}`;
          posPill.hidden = false;
        } else {
          posPill.hidden = true;
        }
      }
    }

    renderDrivePlaylist();
  }

  function renderDrivePlaylist() {
    if (!state.driveModeOpen) return;
    const titleEl = document.getElementById("drive-playlist-title");
    const pillsEl = document.getElementById("drive-playlist-pills");
    const gridEl = document.getElementById("drive-station-grid");
    if (!gridEl) return;

    const active = getActivePlaylist();
    const { list, label } = getActiveCycleList();
    if (titleEl) {
      titleEl.textContent =
        active.stations.length > 0 ? active.name : `${label} (Quick Presets)`;
    }

    if (pillsEl) {
      pillsEl.innerHTML = "";
      if (state.library.playlists.length > 1) {
        for (const pl of state.library.playlists) {
          const pill = el("button", {
            type: "button",
            class: `drive-pl-pill${pl.id === active.id ? " is-active" : ""}`,
            text: `${pl.name} (${pl.stations.length})`,
          });
          pill.addEventListener("click", () => {
            state.library.activePlaylistId = pl.id;
            persistLibrary();
            renderPlaylistUI();
            syncDriveModeUI();
          });
          pillsEl.appendChild(pill);
        }
      }
    }

    gridEl.innerHTML = "";
    if (list.length === 0) {
      gridEl.appendChild(
        el("div", {
          class: "status-note",
          text: "No stations yet — exit Drive Mode to save stations or load your Local Dial.",
        })
      );
      return;
    }

    const curId = state.currentStation?.id;
    const frag = document.createDocumentFragment();
    list.forEach((st, idx) => {
      const isCurrent = st.id === curId;
      const art = el("div", { class: "drive-preset-art" });
      art.style.background = stationGradient(st.name);
      if (st.favicon) {
        const img = el("img", { src: st.favicon, alt: "", loading: "lazy" });
        img.onerror = () => {
          art.innerHTML = "";
          art.textContent = stationMonogram(st.name);
        };
        art.appendChild(img);
      } else {
        art.textContent = stationMonogram(st.name);
      }

      const btn = el(
        "button",
        {
          type: "button",
          class: `drive-preset-btn${isCurrent ? " is-current" : ""}`,
        },
        [
          art,
          el("div", { class: "drive-preset-info" }, [
            el("div", { class: "drive-preset-name", text: `${idx + 1}. ${st.name}` }),
            el("div", {
              class: "drive-preset-meta",
              text:
                isCurrent && state.playbackState === "playing"
                  ? "ON AIR · PLAYING"
                  : formatStationLocation(st),
            }),
          ]),
        ]
      );

      btn.addEventListener("click", () => {
        if (isCurrent && state.playbackState === "playing") {
          engine.pause();
        } else {
          engine.tune(st, true);
        }
      });
      frag.appendChild(btn);
    });
    gridEl.appendChild(frag);
  }

  function openDriveMode() {
    const overlay = document.getElementById("drive-mode-overlay");
    if (!overlay) return;
    state.driveModeOpen = true;
    overlay.hidden = false;
    document.body.classList.add("is-drive-mode");
    updateMiniDockVisibility();
    syncDriveModeUI();
    requestDriveWakeLock();
  }

  function closeDriveMode() {
    const overlay = document.getElementById("drive-mode-overlay");
    if (!overlay) return;
    state.driveModeOpen = false;
    overlay.hidden = true;
    document.body.classList.remove("is-drive-mode");
    releaseDriveWakeLock();
    updateMiniDockVisibility();
  }

  /* ---------- Playlist Rendering & Management ---------- */

  function renderPlaylistUI() {
    const tabsEl = document.getElementById("playlist-tabs");
    const listEl = document.getElementById("playlist-list");
    const emptyEl = document.getElementById("playlist-empty");
    const countLabel = document.getElementById("playlist-count-label");
    const mobileCount = document.getElementById("mobile-playlist-count");
    const deleteBtn = document.getElementById("btn-delete-playlist");

    const active = getActivePlaylist();

    // Render playlist switcher pills
    tabsEl.innerHTML = "";
    for (const pl of state.library.playlists) {
      const btn = el("button", {
        type: "button",
        class: `playlist-pill${pl.id === active.id ? " is-active" : ""}`,
        role: "tab",
        "aria-selected": pl.id === active.id ? "true" : "false",
        text: `${pl.name} (${pl.stations.length})`,
      });
      btn.addEventListener("click", () => {
        state.library.activePlaylistId = pl.id;
        persistLibrary();
        renderPlaylistUI();
        syncSavedButtons();
        updateDeckMetaUI();
      });
      tabsEl.appendChild(btn);
    }

    if (deleteBtn) deleteBtn.hidden = state.library.playlists.length <= 1;
    if (mobileCount) mobileCount.textContent = String(active.stations.length);
    if (countLabel) {
      countLabel.textContent = `${active.stations.length} ${
        active.stations.length === 1 ? "station" : "stations"
      } · Prev/Next cycles this list`;
    }

    listEl.innerHTML = "";
    if (active.stations.length === 0) {
      emptyEl.hidden = false;
      updateUpNextLine();
      return;
    }

    emptyEl.hidden = true;
    active.stations.forEach((st, idx) => {
      const isCurrent = state.currentStation?.id === st.id;
      const thumb = el("div", { class: "station-thumb" });
      thumb.style.background = stationGradient(st.name);
      if (st.favicon) {
        const img = el("img", { src: st.favicon, alt: "", loading: "lazy" });
        img.onerror = () => {
          thumb.innerHTML = "";
          thumb.textContent = stationMonogram(st.name);
        };
        thumb.appendChild(img);
      } else {
        thumb.textContent = stationMonogram(st.name);
      }

      const subParts = [
        formatStationLocation(st),
        st.bitrate ? `${st.bitrate}k` : null,
        st.hls ? "HLS" : st.codec || null,
      ].filter(Boolean);

      const upBtn = el("button", {
        type: "button",
        class: "mini-action-btn",
        title: "Move up",
        "aria-label": `Move ${st.name} up`,
        text: "↑",
      });
      upBtn.disabled = idx === 0;
      upBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (idx === 0) return;
        const arr = active.stations;
        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
        persistLibrary();
        renderPlaylistUI();
        updateDeckMetaUI();
      });

      const downBtn = el("button", {
        type: "button",
        class: "mini-action-btn",
        title: "Move down",
        "aria-label": `Move ${st.name} down`,
        text: "↓",
      });
      downBtn.disabled = idx === active.stations.length - 1;
      downBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (idx >= active.stations.length - 1) return;
        const arr = active.stations;
        [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
        persistLibrary();
        renderPlaylistUI();
        updateDeckMetaUI();
      });

      const removeBtn = el("button", {
        type: "button",
        class: "mini-action-btn mini-action-btn--danger",
        title: "Remove from playlist",
        "aria-label": `Remove ${st.name}`,
        text: "✕",
      });
      removeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        active.stations.splice(idx, 1);
        persistLibrary();
        renderPlaylistUI();
        syncSavedButtons();
        updateDeckMetaUI();
        showToast(`Removed "${st.name}"`);
      });

      const li = el(
        "li",
        { class: `playlist-item${isCurrent ? " is-current" : ""}`, "data-station-id": st.id },
        [
          el("span", {
            class: "playlist-idx",
            text: isCurrent && state.playbackState === "playing" ? "▶" : String(idx + 1),
          }),
          thumb,
          el("div", { class: "playlist-item-info" }, [
            el("div", { class: "playlist-item-name", text: st.name }),
            el("div", { class: "playlist-item-sub", text: subParts.join(" · ") }),
          ]),
          el("div", { class: "playlist-item-actions" }, [upBtn, downBtn, removeBtn]),
        ]
      );

      li.addEventListener("click", () => {
        if (isCurrent && state.playbackState === "playing") {
          engine.pause();
        } else {
          engine.tune(st, true);
        }
      });

      listEl.appendChild(li);
    });

    updateUpNextLine();
  }

  function renderRecentList() {
    const card = document.getElementById("recent-card");
    const listEl = document.getElementById("recent-list");
    if (!card || !listEl) return;

    if (state.library.recent.length === 0) {
      card.hidden = true;
      return;
    }

    card.hidden = false;
    listEl.innerHTML = "";
    for (const st of state.library.recent.slice(0, 6)) {
      const btn = el("button", { type: "button", class: "recent-item" }, [
        el("span", { class: "recent-item-name", text: st.name }),
        el("span", { class: "recent-item-loc", text: formatStationLocation(st) }),
      ]);
      btn.addEventListener("click", () => engine.tune(st, true));
      listEl.appendChild(btn);
    }
  }

  /* ---------- Station Card Grid Rendering ---------- */

  function createStationCard(st) {
    const isPlaying = state.currentStation?.id === st.id && state.playbackState === "playing";
    const isSaved = isStationInActivePlaylist(st.id);

    const art = el("div", { class: "station-card-art" });
    art.style.background = stationGradient(st.name);
    if (st.favicon) {
      const img = el("img", { src: st.favicon, alt: "", loading: "lazy" });
      img.onerror = () => {
        art.innerHTML = "";
        art.textContent = stationMonogram(st.name);
      };
      art.appendChild(img);
    } else {
      art.textContent = stationMonogram(st.name);
    }

    const badges = [];
    if (typeof st.distanceMiles === "number") {
      badges.push(
        el("span", {
          class: "station-meta-badge station-meta-badge--dist",
          text: st.distanceMiles <= 1 ? "Local" : `${st.distanceMiles} mi`,
        })
      );
    }
    const formatText = [st.hls ? "HLS" : st.codec || "MP3", st.bitrate ? `${st.bitrate}k` : null]
      .filter(Boolean)
      .join(" ");
    if (formatText) {
      badges.push(el("span", { class: "station-meta-badge", text: formatText }));
    }
    if (!st.isHttps) {
      badges.push(
        el("span", {
          class: "station-meta-badge station-meta-badge--relay",
          text: "Relayed",
          title: "HTTP stream upgraded via Remlap Labs HTTPS relay",
        })
      );
    }
    for (const tag of (st.tags || []).slice(0, 2)) {
      badges.push(el("span", { class: "station-meta-badge", text: tag }));
    }

    const tuneBtn = el("button", {
      type: "button",
      class: "station-tune-btn",
      text: isPlaying ? "⏸ Playing" : "▶ Tune",
    });
    tuneBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (state.currentStation?.id === st.id && state.playbackState === "playing") {
        engine.pause();
      } else {
        engine.tune(st, true);
      }
    });

    const saveBtn = el("button", {
      type: "button",
      class: `station-save-btn${isSaved ? " is-saved" : ""}`,
      "data-save-station-id": st.id,
      text: isSaved ? "★ Saved" : "+ Save",
    });
    saveBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleStationInActivePlaylist(st);
    });

    const card = el(
      "article",
      {
        class: `station-card${isPlaying ? " is-playing" : ""}`,
        "data-card-station-id": st.id,
      },
      [
        el("div", {}, [
          el("div", { class: "station-card-head" }, [
            art,
            el("div", { class: "station-card-title-wrap" }, [
              el("h3", { class: "station-card-name", text: st.name }),
              el("div", { class: "station-card-loc", text: formatStationLocation(st) }),
            ]),
          ]),
          el("div", { class: "station-card-tags", style: "margin-top:0.65rem" }, badges),
        ]),
        el("div", { class: "station-card-footer" }, [tuneBtn, saveBtn]),
      ]
    );

    card.addEventListener("click", () => {
      engine.tune(st, true);
    });

    return card;
  }

  function renderStationGrid(containerId, stations, emptyMsg) {
    const grid = document.getElementById(containerId);
    if (!grid) return;
    grid.innerHTML = "";
    if (!stations || stations.length === 0) {
      grid.appendChild(el("div", { class: "status-note", text: emptyMsg }));
      return;
    }
    const frag = document.createDocumentFragment();
    for (const st of stations) {
      frag.appendChild(createStationCard(st));
    }
    grid.appendChild(frag);
  }

  function syncSavedButtons() {
    document.querySelectorAll("[data-save-station-id]").forEach((btn) => {
      const id = btn.getAttribute("data-save-station-id");
      const saved = isStationInActivePlaylist(id);
      btn.classList.toggle("is-saved", saved);
      btn.textContent = saved ? "★ Saved" : "+ Save";
    });
    const saveCur = document.getElementById("btn-save-current");
    if (saveCur && state.currentStation) {
      saveCur.classList.toggle("is-saved", isStationInActivePlaylist(state.currentStation.id));
    }
  }

  function syncPlayingCards() {
    const curId = state.currentStation?.id;
    const isPlaying = state.playbackState === "playing";
    document.querySelectorAll("[data-card-station-id]").forEach((card) => {
      const id = card.getAttribute("data-card-station-id");
      const active = id === curId && isPlaying;
      card.classList.toggle("is-playing", active);
      const btn = card.querySelector(".station-tune-btn");
      if (btn) btn.textContent = active ? "⏸ Playing" : "▶ Tune";
    });
    document.querySelectorAll(".playlist-item").forEach((item, idx) => {
      const id = item.getAttribute("data-station-id");
      const active = id === curId;
      item.classList.toggle("is-current", active);
      const idxEl = item.querySelector(".playlist-idx");
      if (idxEl) idxEl.textContent = active && isPlaying ? "▶" : String(idx + 1);
    });
  }

  /* ---------- Local Dial & Geolocation ---------- */

  function locationQueryString(loc) {
    if (!loc) return "";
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

  function updateLocationLabels() {
    const loc = state.location;
    if (!loc) return;
    const place = [loc.city, loc.regionCode || loc.region || loc.country]
      .filter(Boolean)
      .join(", ");
    const mastheadLoc = document.getElementById("radio-masthead-location");
    const heading = document.getElementById("local-dial-heading");
    if (mastheadLoc) mastheadLoc.textContent = `${place} Local Dial`;
    if (heading) heading.textContent = `Local Stations · ${place}`;
  }

  function renderFilteredLocalStations() {
    const filterInput = document.getElementById("local-filter-input");
    const countEl = document.getElementById("explorer-status-count");
    const term = (filterInput ? filterInput.value : "").trim().toLowerCase();

    const filtered = term
      ? state.localStations.filter((st) => {
          const hay = `${st.name} ${st.state} ${st.country} ${(st.tags || []).join(" ")}`.toLowerCase();
          return hay.includes(term);
        })
      : state.localStations;

    renderStationGrid(
      "local-station-grid",
      filtered,
      term
        ? `No local stations match "${filterInput.value.trim()}". Try clearing the filter or searching Explore All Stations.`
        : "No local stations found for this area. Try searching a nearby major city or browsing the Global Directory."
    );

    if (state.activeExplorerTab === "local" && countEl) {
      countEl.textContent = term
        ? `${filtered.length} of ${state.localStations.length} local stations`
        : `${state.localStations.length} local stations`;
    }
  }

  async function loadLocalStations() {
    const grid = document.getElementById("local-station-grid");
    const heading = document.getElementById("local-dial-heading");
    const filterInput = document.getElementById("local-filter-input");
    if (filterInput) filterInput.value = "";
    if (grid) {
      grid.innerHTML = "";
      grid.appendChild(el("div", { class: "status-note", text: "Scanning local airwaves…" }));
    }

    try {
      const baseQs = state.isLocationOverride ? locationQueryString(state.location) : "";
      const qs = baseQs ? `${baseQs}&limit=60` : "?limit=60";
      const res = await fetch(`/api/radio/local${qs}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.localStations = Array.isArray(data.stations) ? data.stations : [];
      if (heading && data.locationLabel) {
        heading.textContent = `Local Stations · ${data.locationLabel}`;
      }
      renderFilteredLocalStations();
      updateUpNextLine();

      // If no station is loaded yet, preload the first playlist or local station onto the deck (paused)
      if (!state.currentStation) {
        const init = pickInitialStation();
        if (init) engine.tune(init, false);
      }
    } catch {
      renderStationGrid(
        "local-station-grid",
        [],
        "Unable to reach the radio directory right now. Please try again in a moment."
      );
    }
  }

  function applyRadioLocation(loc, persist = true) {
    state.location = loc;
    state.isLocationOverride = true;
    if (persist) writeStorage(STORAGE_KEYS.location, JSON.stringify(loc));
    updateLocationLabels();
    const resultsBox = document.getElementById("radio-location-results");
    if (resultsBox) resultsBox.innerHTML = "";
    loadLocalStations();
  }

  async function searchLocalLocation(query) {
    const resultsBox = document.getElementById("radio-location-results");
    if (!resultsBox) return;
    if (query.trim().length < 2) {
      resultsBox.innerHTML = "";
      return;
    }
    resultsBox.innerHTML = "";
    resultsBox.appendChild(el("div", { class: "status-note", text: "Searching cities…" }));

    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      resultsBox.innerHTML = "";
      if (!data.results || data.results.length === 0) {
        resultsBox.appendChild(
          el("div", { class: "status-note", text: "No matching cities found. Try another town or metro." })
        );
        return;
      }

      for (const item of data.results) {
        const label = [item.name, item.region, item.country].filter(Boolean).join(", ");
        const btn = el("button", { type: "button", class: "city-result-btn" }, [
          el("span", { text: label }),
          el("span", { class: "city-result-sub", text: `${item.latitude.toFixed(2)}, ${item.longitude.toFixed(2)}` }),
        ]);
        btn.addEventListener("click", () => {
          applyRadioLocation({
            city: item.name,
            region: item.region,
            regionCode: item.regionCode || "",
            country: item.country,
            latitude: item.latitude,
            longitude: item.longitude,
            timezone: item.timezone || "UTC",
            source: "user-override",
          });
          showToast(`Tuned local dial to ${label}`);
        });
        resultsBox.appendChild(btn);
      }
    } catch {
      resultsBox.innerHTML = "";
      resultsBox.appendChild(el("div", { class: "status-note", text: "City search temporarily unavailable." }));
    }
  }

  function requestBrowserGps() {
    const statusEl = document.getElementById("radio-gps-status");
    const btn = document.getElementById("radio-gps-btn");
    if (!navigator.geolocation) {
      showToast("Geolocation is not supported by your browser");
      return;
    }
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = "Requesting precise browser location…";
    }
    if (btn) btn.disabled = true;

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        let city = "Current Location";
        let region = "";
        let regionCode = "";
        let country = "US";

        try {
          const res = await fetch(`/api/reverse-geocode?lat=${lat}&lon=${lon}`);
          if (res.ok) {
            const data = await res.json();
            if (data.result) {
              city = data.result.name || city;
              region = data.result.region || "";
              regionCode = data.result.regionCode || "";
              country = data.result.country || "US";
            }
          }
        } catch {
          // Use coordinates directly
        }

        if (btn) btn.disabled = false;
        if (statusEl) {
          statusEl.textContent = `GPS locked: ${[city, regionCode || region].filter(Boolean).join(", ")}`;
        }
        applyRadioLocation({
          city,
          region,
          regionCode,
          country,
          latitude: lat,
          longitude: lon,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          source: "browser-gps",
        });
      },
      () => {
        if (btn) btn.disabled = false;
        if (statusEl) {
          statusEl.textContent = "Location permission declined — enter any city below instead.";
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }

  /* ---------- Global Worldwide Directory ---------- */

  async function loadGlobalStations(append = false) {
    const grid = document.getElementById("explore-station-grid");
    const loadMoreRow = document.getElementById("explore-load-more-row");
    const countEl = document.getElementById("explorer-status-count");
    const es = state.exploreState;

    if (!append) {
      es.offset = 0;
      if (grid) {
        grid.innerHTML = "";
        grid.appendChild(el("div", { class: "status-note", text: "Searching global stations…" }));
      }
    }

    const params = new URLSearchParams({
      limit: "30",
      offset: String(es.offset),
      order: es.order,
    });
    if (es.query) params.set("q", es.query);
    if (es.tag) params.set("tag", es.tag);
    if (es.country) params.set("country", es.country);
    if (es.mode) params.set("mode", es.mode);

    try {
      const res = await fetch(`/api/radio/search?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const rows = Array.isArray(data.stations) ? data.stations : [];
      es.loadedOnce = true;

      if (append) {
        const existingIds = new Set(state.exploreStations.map((s) => s.id));
        state.exploreStations = [
          ...state.exploreStations,
          ...rows.filter((r) => !existingIds.has(r.id)),
        ];
      } else {
        state.exploreStations = rows;
      }

      es.hasMore = rows.length >= 28;
      if (loadMoreRow) loadMoreRow.hidden = !es.hasMore;

      renderStationGrid(
        "explore-station-grid",
        state.exploreStations,
        "No matching stations found. Try broadening your search or clearing filters."
      );
      if (state.activeExplorerTab === "explore" && countEl) {
        countEl.textContent = `Showing ${state.exploreStations.length} stations`;
      }
    } catch {
      if (!append) {
        renderStationGrid(
          "explore-station-grid",
          [],
          "Global radio directory temporarily unavailable."
        );
      }
    }
  }

  /* ---------- Share / Portable Link / Import-Export ---------- */

  function encodeBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeBase64Url(b64) {
    const padded = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function buildShareLinkForActivePlaylist() {
    const pl = getActivePlaylist();
    const compactPayload = {
      v: 1,
      n: pl.name,
      s: pl.stations.map((st) => ({
        i: st.id,
        n: st.name,
        u: st.streamUrl,
        f: st.favicon || "",
        c: st.countryCode || "",
        st: st.state || "",
        b: st.bitrate || 0,
        h: st.hls ? 1 : 0,
        co: st.codec || "",
      })),
    };
    const encoded = encodeBase64Url(JSON.stringify(compactPayload));
    return `${window.location.origin}/radio#playlist=${encoded}`;
  }

  function parseSharedPlaylistCode(rawInput) {
    const trimmed = String(rawInput || "").trim();
    if (!trimmed) return null;
    let token = trimmed;
    const hashIdx = trimmed.indexOf("playlist=");
    if (hashIdx >= 0) token = trimmed.slice(hashIdx + "playlist=".length);

    try {
      const jsonStr = decodeBase64Url(token);
      const data = JSON.parse(jsonStr);
      if (!data || !Array.isArray(data.s)) return null;
      const stations = data.s
        .filter((item) => item && typeof item.u === "string" && /^https?:\/\//i.test(item.u))
        .map((item) =>
          compactStation({
            id: item.i || item.u,
            name: item.n || "Radio Station",
            streamUrl: item.u,
            favicon: item.f || null,
            countryCode: item.c || "",
            state: item.st || "",
            bitrate: Number(item.b) || 0,
            hls: Boolean(item.h),
            codec: item.co || "MP3",
          })
        );
      if (stations.length === 0) return null;
      return {
        name: String(data.n || "Shared Playlist").slice(0, 40),
        stations,
      };
    } catch {
      return null;
    }
  }

  function importSharedPlaylist(shared) {
    const newId = `pl_${Date.now()}`;
    state.library.playlists.push({
      id: newId,
      name: shared.name,
      stations: shared.stations.map(compactStation),
    });
    state.library.activePlaylistId = newId;
    persistLibrary();
    renderPlaylistUI();
    syncSavedButtons();
    updateDeckMetaUI();
    showToast(`Imported "${shared.name}" (${shared.stations.length} stations)`);
  }

  function checkIncomingHashPlaylist() {
    if (!window.location.hash || !window.location.hash.includes("playlist=")) return;
    const parsed = parseSharedPlaylistCode(window.location.hash);
    if (!parsed) return;
    state.pendingSharedImport = parsed;
    const banner = document.getElementById("shared-import-banner");
    const titleEl = document.getElementById("shared-import-title");
    const metaEl = document.getElementById("shared-import-meta");
    if (titleEl) titleEl.textContent = `Shared playlist: "${parsed.name}"`;
    if (metaEl) {
      metaEl.textContent = `${parsed.stations.length} stations ready to add to your Radio Deck.`;
    }
    if (banner) banner.hidden = false;
  }

  /* ---------- Sleep Timer ---------- */

  function setSleepTimer(minutes) {
    if (state.sleepInterval) {
      clearInterval(state.sleepInterval);
      state.sleepInterval = null;
    }
    const countdownEl = document.getElementById("sleep-countdown");
    if (!minutes || minutes <= 0) {
      state.sleepEndsAt = null;
      if (countdownEl) countdownEl.hidden = true;
      return;
    }

    state.sleepEndsAt = Date.now() + minutes * 60 * 1000;
    if (countdownEl) countdownEl.hidden = false;

    const tick = () => {
      const remMs = state.sleepEndsAt - Date.now();
      if (remMs <= 0) {
        clearInterval(state.sleepInterval);
        state.sleepInterval = null;
        state.sleepEndsAt = null;
        if (countdownEl) countdownEl.hidden = true;
        const select = document.getElementById("sleep-timer-select");
        if (select) select.value = "0";
        engine.pause();
        showToast("Sleep timer finished — radio paused");
        return;
      }
      if (countdownEl) countdownEl.textContent = formatDuration(remMs / 1000);
    };
    tick();
    state.sleepInterval = setInterval(tick, 1000);
    showToast(`Sleep timer set for ${minutes} minutes`);
  }

  /* ---------- Explorer & Mobile Tab Switching ---------- */

  function setExplorerTab(tab) {
    state.activeExplorerTab = tab;
    const localPane = document.getElementById("pane-local");
    const explorePane = document.getElementById("pane-explore");
    const tabLocal = document.getElementById("tab-local");
    const tabExplore = document.getElementById("tab-explore");
    const countEl = document.getElementById("explorer-status-count");

    if (localPane) localPane.hidden = tab !== "local";
    if (explorePane) explorePane.hidden = tab !== "explore";
    if (tabLocal) {
      tabLocal.classList.toggle("is-active", tab === "local");
      tabLocal.setAttribute("aria-selected", tab === "local" ? "true" : "false");
    }
    if (tabExplore) {
      tabExplore.classList.toggle("is-active", tab === "explore");
      tabExplore.setAttribute("aria-selected", tab === "explore" ? "true" : "false");
    }

    if (tab === "explore" && !state.exploreState.loadedOnce) {
      loadGlobalStations(false);
    } else if (countEl) {
      countEl.textContent =
        tab === "local"
          ? `${state.localStations.length} local stations`
          : `Showing ${state.exploreStations.length} stations`;
    }
  }

  function setMobileView(view) {
    state.mobileView = view;
    const ws = document.getElementById("radio-workspace");
    if (ws) ws.setAttribute("data-mobile-view", view);
    document.querySelectorAll(".mobile-tab").forEach((btn) => {
      const match = btn.getAttribute("data-mobile-view") === view;
      btn.classList.toggle("is-active", match);
      btn.setAttribute("aria-selected", match ? "true" : "false");
    });
    if (view === "local") setExplorerTab("local");
    if (view === "explore") setExplorerTab("explore");
  }

  /* ---------- Theme, Modals & Event Wiring ---------- */

  function applyTheme(nextTheme, persist = false) {
    state.theme = nextTheme;
    document.documentElement.setAttribute("data-theme", nextTheme);
    const btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.textContent = nextTheme === "dark" ? "Light" : "Dark";
    if (persist) writeStorage(STORAGE_KEYS.theme, nextTheme);
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add("is-open");
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove("is-open");
  }

  function wireControls() {
    // Theme
    const savedTheme = readStorage(STORAGE_KEYS.theme);
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(
      savedTheme === "dark" || savedTheme === "light" ? savedTheme : prefersDark ? "dark" : "light"
    );
    document.getElementById("theme-toggle-btn")?.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark", true);
    });

    // Main & Mini Transport
    document.getElementById("btn-play")?.addEventListener("click", () => engine.togglePlay());
    document.getElementById("mini-play")?.addEventListener("click", () => engine.togglePlay());
    document.getElementById("btn-prev")?.addEventListener("click", () => cycleStation(-1));
    document.getElementById("mini-prev")?.addEventListener("click", () => cycleStation(-1));
    document.getElementById("btn-next")?.addEventListener("click", () => cycleStation(1));
    document.getElementById("mini-next")?.addEventListener("click", () => cycleStation(1));
    document.getElementById("deck-resync-btn")?.addEventListener("click", () => engine.resyncLiveEdge());
    document.getElementById("deck-retry-btn")?.addEventListener("click", () => engine.resumeOrStart());
    document.getElementById("deck-skip-error-btn")?.addEventListener("click", () => cycleStation(1));
    document.getElementById("mini-dock-info")?.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("btn-save-current")?.addEventListener("click", () => {
      if (state.currentStation) toggleStationInActivePlaylist(state.currentStation);
    });

    // Volume & Mute
    const volSlider = document.getElementById("volume-slider");
    const muteBtn = document.getElementById("btn-mute");
    const applyVolumeUI = () => {
      if (volSlider) volSlider.value = String(state.prefs.muted ? 0 : state.prefs.volume);
      if (muteBtn) muteBtn.classList.toggle("is-muted", state.prefs.muted || state.prefs.volume === 0);
      engine.setVolume(state.prefs.volume, state.prefs.muted);
    };
    applyVolumeUI();

    volSlider?.addEventListener("input", () => {
      const val = Number(volSlider.value);
      state.prefs.volume = val;
      state.prefs.muted = val === 0;
      applyVolumeUI();
      persistPrefs();
    });

    muteBtn?.addEventListener("click", () => {
      state.prefs.muted = !state.prefs.muted;
      if (!state.prefs.muted && state.prefs.volume === 0) state.prefs.volume = 70;
      applyVolumeUI();
      persistPrefs();
    });

    // Sleep Timer
    document.getElementById("sleep-timer-select")?.addEventListener("change", (e) => {
      setSleepTimer(Number(e.target.value));
    });

    // Playlist Management Buttons
    document.getElementById("btn-new-playlist")?.addEventListener("click", () => {
      const name = window.prompt("New playlist name (e.g., Commute, Local, Focus):");
      if (!name || !name.trim()) return;
      const newPl = {
        id: `pl_${Date.now()}`,
        name: name.trim().slice(0, 40),
        stations: [],
      };
      state.library.playlists.push(newPl);
      state.library.activePlaylistId = newPl.id;
      persistLibrary();
      renderPlaylistUI();
      syncSavedButtons();
      updateDeckMetaUI();
      showToast(`Created playlist "${newPl.name}"`);
    });

    document.getElementById("btn-rename-playlist")?.addEventListener("click", () => {
      const active = getActivePlaylist();
      const next = window.prompt("Rename playlist:", active.name);
      if (!next || !next.trim()) return;
      active.name = next.trim().slice(0, 40);
      persistLibrary();
      renderPlaylistUI();
      updateDeckMetaUI();
    });

    document.getElementById("btn-delete-playlist")?.addEventListener("click", () => {
      if (state.library.playlists.length <= 1) return;
      const active = getActivePlaylist();
      if (!window.confirm(`Delete playlist "${active.name}"?`)) return;
      state.library.playlists = state.library.playlists.filter((p) => p.id !== active.id);
      state.library.activePlaylistId = state.library.playlists[0].id;
      persistLibrary();
      renderPlaylistUI();
      syncSavedButtons();
      updateDeckMetaUI();
      showToast(`Deleted "${active.name}"`);
    });

    document.getElementById("btn-toggle-playlist-card")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const card = btn.closest(".playlist-card");
      if (!card) return;
      const collapsed = card.classList.toggle("is-collapsed");
      btn.textContent = collapsed ? "Show" : "Hide";
      btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    });

    const addTopLocalToPlaylist = (count = 8) => {
      if (state.localStations.length === 0) {
        showToast("Local stations are still loading — try again in a second");
        return;
      }
      const pl = getActivePlaylist();
      let added = 0;
      for (const st of state.localStations.slice(0, count)) {
        if (!pl.stations.some((s) => s.id === st.id)) {
          pl.stations.push(compactStation(st));
          added += 1;
        }
      }
      persistLibrary();
      renderPlaylistUI();
      syncSavedButtons();
      updateDeckMetaUI();
      showToast(
        added > 0
          ? `Added ${added} local stations to ${pl.name}`
          : `Top local stations are already in ${pl.name}`
      );
    };

    document.getElementById("btn-seed-local")?.addEventListener("click", () => addTopLocalToPlaylist(8));
    document.getElementById("btn-add-top-local")?.addEventListener("click", () => addTopLocalToPlaylist(8));

    document.getElementById("btn-clear-recent")?.addEventListener("click", () => {
      state.library.recent = [];
      persistLibrary();
      renderRecentList();
    });

    // Explorer Tabs & Mobile Tabs
    document.querySelectorAll("[data-explorer]").forEach((btn) => {
      btn.addEventListener("click", () => setExplorerTab(btn.getAttribute("data-explorer")));
    });
    document.querySelectorAll(".mobile-tab").forEach((btn) => {
      btn.addEventListener("click", () => setMobileView(btn.getAttribute("data-mobile-view")));
    });

    // Local Location Search & Quick Cities
    document.getElementById("radio-gps-btn")?.addEventListener("click", requestBrowserGps);
    document.getElementById("radio-location-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("radio-location-input");
      if (input) searchLocalLocation(input.value);
    });
    document.getElementById("local-filter-input")?.addEventListener("input", () => {
      renderFilteredLocalStations();
    });

    const quickCitiesEl = document.getElementById("radio-quick-cities");
    if (quickCitiesEl) {
      for (const city of QUICK_CITIES) {
        const chip = el("button", {
          type: "button",
          class: "genre-chip",
          text: city.regionCode ? `${city.name}, ${city.regionCode}` : `${city.name}, ${city.country}`,
        });
        chip.addEventListener("click", () => {
          applyRadioLocation({
            city: city.name,
            region: city.region,
            regionCode: city.regionCode,
            country: city.country,
            latitude: city.latitude,
            longitude: city.longitude,
            timezone: city.timezone,
            source: "user-override",
          });
          showToast(`Tuned local dial to ${city.name}`);
        });
        quickCitiesEl.appendChild(chip);
      }
    }

    // Global Search, Filters & Genre Chips
    const genreBox = document.getElementById("genre-chips");
    if (genreBox) {
      GENRE_CHIPS.forEach((g, idx) => {
        const chip = el("button", {
          type: "button",
          class: `genre-chip${idx === 0 ? " is-active" : ""}`,
          text: g.label,
        });
        chip.addEventListener("click", () => {
          genreBox.querySelectorAll(".genre-chip").forEach((c) => c.classList.remove("is-active"));
          chip.classList.add("is-active");
          state.exploreState.tag = g.tag || "";
          state.exploreState.mode = g.mode || (g.tag ? "tag" : "top");
          if (g.mode === "trending") {
            state.exploreState.order = "clicktrend";
            const sortSel = document.getElementById("filter-sort");
            if (sortSel) sortSel.value = "clicktrend";
          } else if (state.exploreState.order === "clicktrend") {
            state.exploreState.order = "clickcount";
            const sortSel = document.getElementById("filter-sort");
            if (sortSel) sortSel.value = "clickcount";
          }
          loadGlobalStations(false);
        });
        genreBox.appendChild(chip);
      });
    }

    document.getElementById("global-search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("global-search-input");
      state.exploreState.query = input ? input.value.trim() : "";
      state.exploreState.mode = state.exploreState.query ? "search" : "top";
      loadGlobalStations(false);
    });

    document.getElementById("filter-country")?.addEventListener("change", (e) => {
      state.exploreState.country = e.target.value;
      loadGlobalStations(false);
    });

    document.getElementById("filter-sort")?.addEventListener("change", (e) => {
      state.exploreState.order = e.target.value;
      loadGlobalStations(false);
    });

    document.getElementById("btn-reset-explore")?.addEventListener("click", () => {
      const searchIn = document.getElementById("global-search-input");
      const countrySel = document.getElementById("filter-country");
      const sortSel = document.getElementById("filter-sort");
      if (searchIn) searchIn.value = "";
      if (countrySel) countrySel.value = "";
      if (sortSel) sortSel.value = "clickcount";
      state.exploreState.query = "";
      state.exploreState.tag = "";
      state.exploreState.country = "";
      state.exploreState.order = "clickcount";
      state.exploreState.mode = "top";
      document.querySelectorAll("#genre-chips .genre-chip").forEach((c, i) => {
        c.classList.toggle("is-active", i === 0);
      });
      loadGlobalStations(false);
    });

    document.getElementById("btn-load-more")?.addEventListener("click", () => {
      state.exploreState.offset += 30;
      loadGlobalStations(true);
    });

    // Custom URL Modal
    const openCustom = () => {
      const status = document.getElementById("custom-url-status");
      if (status) status.hidden = true;
      openModal("custom-url-modal");
      document.getElementById("custom-stream-url")?.focus();
    };
    document.getElementById("open-custom-url-btn")?.addEventListener("click", openCustom);
    document.getElementById("btn-empty-custom")?.addEventListener("click", openCustom);
    document.getElementById("close-custom-url-modal")?.addEventListener("click", () => closeModal("custom-url-modal"));

    let lastResolvedCustom = null;
    document.getElementById("btn-inspect-url")?.addEventListener("click", async () => {
      const urlInput = document.getElementById("custom-stream-url");
      const nameInput = document.getElementById("custom-stream-name");
      const genreInput = document.getElementById("custom-stream-genre");
      const statusEl = document.getElementById("custom-url-status");
      const rawUrl = urlInput?.value.trim() || "";
      if (!rawUrl) return;

      if (statusEl) {
        statusEl.hidden = false;
        statusEl.classList.remove("is-error");
        statusEl.textContent = "Inspecting stream headers…";
      }
      try {
        const res = await fetch(`/api/radio/resolve?url=${encodeURIComponent(rawUrl)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        lastResolvedCustom = data;
        if (data.name && nameInput && !nameInput.value.trim()) nameInput.value = data.name;
        if (data.genre && genreInput && !genreInput.value.trim()) genreInput.value = data.genre;
        if (statusEl) {
          statusEl.textContent = `Verified! ${data.hls ? "HLS" : data.contentType || "Audio"}${
            data.bitrate ? ` · ${data.bitrate} kbps` : ""
          }`;
        }
      } catch {
        if (statusEl) {
          statusEl.classList.add("is-error");
          statusEl.textContent = "Could not inspect headers automatically, but you can still add and try playing it.";
        }
      }
    });

    document.getElementById("custom-url-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const rawUrl = document.getElementById("custom-stream-url")?.value.trim() || "";
      const name = document.getElementById("custom-stream-name")?.value.trim() || "";
      const locText = document.getElementById("custom-stream-location")?.value.trim() || "";
      const genreText = document.getElementById("custom-stream-genre")?.value.trim() || "";
      if (!rawUrl || !name) return;

      const resolvedUrl =
        lastResolvedCustom && lastResolvedCustom.url === rawUrl
          ? lastResolvedCustom.streamUrl
          : rawUrl;
      const isHls =
        (lastResolvedCustom && lastResolvedCustom.url === rawUrl && lastResolvedCustom.hls) ||
        /\.m3u8(\?|$)/i.test(resolvedUrl);

      const customStation = compactStation({
        id: `custom_${hashString(resolvedUrl)}`,
        name,
        streamUrl: resolvedUrl,
        state: locText,
        tags: genreText
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        codec: isHls ? "HLS" : "STREAM",
        bitrate: (lastResolvedCustom && lastResolvedCustom.bitrate) || 0,
        hls: isHls,
      });

      const pl = getActivePlaylist();
      if (!pl.stations.some((s) => s.id === customStation.id)) {
        pl.stations.push(customStation);
        persistLibrary();
        renderPlaylistUI();
      }
      closeModal("custom-url-modal");
      document.getElementById("custom-url-form")?.reset();
      lastResolvedCustom = null;
      engine.tune(customStation, true);
      showToast(`Added & tuned "${customStation.name}"`);
    });

    // Share / Backup Modal
    const openShareModal = () => {
      const pl = getActivePlaylist();
      const nameSpan = document.getElementById("share-playlist-name");
      const linkIn = document.getElementById("share-link-input");
      const feedback = document.getElementById("share-feedback");
      if (nameSpan) nameSpan.textContent = `${pl.name} (${pl.stations.length})`;
      if (linkIn) linkIn.value = buildShareLinkForActivePlaylist();
      if (feedback) feedback.hidden = true;
      openModal("share-modal");
    };
    document.getElementById("open-share-btn")?.addEventListener("click", openShareModal);
    document.getElementById("btn-share-inline")?.addEventListener("click", openShareModal);
    document.getElementById("close-share-modal")?.addEventListener("click", () => closeModal("share-modal"));

    document.getElementById("btn-copy-share-link")?.addEventListener("click", async () => {
      const linkIn = document.getElementById("share-link-input");
      const feedback = document.getElementById("share-feedback");
      if (!linkIn) return;
      try {
        await navigator.clipboard.writeText(linkIn.value);
        if (feedback) {
          feedback.hidden = false;
          feedback.classList.remove("is-error");
          feedback.textContent = "Copied portable link! Open it on your phone or desktop to transfer.";
        }
      } catch {
        linkIn.select();
        document.execCommand("copy");
        if (feedback) {
          feedback.hidden = false;
          feedback.textContent = "Link selected — press Copy.";
        }
      }
    });

    document.getElementById("btn-export-json")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.library, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = el("a", {
        href: url,
        download: `remlap-radio-playlists-${new Date().toISOString().slice(0, 10)}.json`,
      });
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Downloaded playlists backup JSON");
    });

    document.getElementById("import-json-input")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (data && Array.isArray(data.playlists) && data.playlists.length > 0) {
          for (const pl of data.playlists) {
            if (!pl || !Array.isArray(pl.stations)) continue;
            state.library.playlists.push({
              id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: String(pl.name || "Imported").slice(0, 40),
              stations: pl.stations.filter((s) => s && s.streamUrl).map(compactStation),
            });
          }
          persistLibrary();
          renderPlaylistUI();
          syncSavedButtons();
          updateDeckMetaUI();
          closeModal("share-modal");
          showToast("Imported playlists from JSON backup");
        } else {
          showToast("Invalid playlist backup file");
        }
      } catch {
        showToast("Could not parse JSON file");
      }
      e.target.value = "";
    });

    document.getElementById("btn-import-link")?.addEventListener("click", () => {
      const input = document.getElementById("import-link-input");
      const parsed = parseSharedPlaylistCode(input?.value || "");
      if (!parsed) {
        showToast("Invalid shared playlist link or code");
        return;
      }
      importSharedPlaylist(parsed);
      if (input) input.value = "";
      closeModal("share-modal");
    });

    // Incoming Shared Playlist Banner
    document.getElementById("shared-import-accept")?.addEventListener("click", () => {
      if (state.pendingSharedImport) {
        importSharedPlaylist(state.pendingSharedImport);
        state.pendingSharedImport = null;
      }
      const banner = document.getElementById("shared-import-banner");
      if (banner) banner.hidden = true;
      window.history.replaceState(null, "", window.location.pathname);
    });
    document.getElementById("shared-import-dismiss")?.addEventListener("click", () => {
      state.pendingSharedImport = null;
      const banner = document.getElementById("shared-import-banner");
      if (banner) banner.hidden = true;
      window.history.replaceState(null, "", window.location.pathname);
    });

    // Roadmap Modal & Backdrop Clicks
    document.querySelectorAll(".roadmap-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-roadmap");
        document.querySelectorAll(".roadmap-item").forEach((item) => {
          item.classList.toggle("is-highlighted", item.getAttribute("data-roadmap-item") === target);
        });
        openModal("roadmap-modal");
      });
    });
    document.getElementById("close-roadmap-modal")?.addEventListener("click", () => closeModal("roadmap-modal"));

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.remove("is-open");
      });
    });

    // Driving Mode Controls & Swipe Gestures
    document.getElementById("open-drive-mode-btn")?.addEventListener("click", openDriveMode);
    document.getElementById("close-drive-mode-btn")?.addEventListener("click", closeDriveMode);
    document.getElementById("drive-prev-btn")?.addEventListener("click", () => cycleStation(-1));
    document.getElementById("drive-play-btn")?.addEventListener("click", () => engine.togglePlay());
    document.getElementById("drive-next-btn")?.addEventListener("click", () => cycleStation(1));

    const swipeSurface = document.getElementById("drive-swipe-surface");
    if (swipeSurface) {
      let touchStartX = null;
      let touchStartY = null;
      swipeSurface.addEventListener(
        "touchstart",
        (e) => {
          if (e.touches.length !== 1) return;
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        },
        { passive: true }
      );
      swipeSurface.addEventListener(
        "touchend",
        (e) => {
          if (touchStartX === null || touchStartY === null) return;
          const dx = e.changedTouches[0].clientX - touchStartX;
          const dy = e.changedTouches[0].clientY - touchStartY;
          touchStartX = null;
          touchStartY = null;
          if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            cycleStation(dx < 0 ? 1 : -1);
          }
        },
        { passive: true }
      );
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && state.driveModeOpen) {
        requestDriveWakeLock();
      }
    });

    // Keyboard Shortcuts (ignore when typing in inputs)
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.driveModeOpen) {
          closeDriveMode();
          return;
        }
        document.querySelectorAll(".modal-backdrop.is-open").forEach((m) => m.classList.remove("is-open"));
        return;
      }
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space") {
        e.preventDefault();
        engine.togglePlay();
      } else if (e.key === "ArrowLeft" || e.key === "[") {
        e.preventDefault();
        cycleStation(-1);
      } else if (e.key === "ArrowRight" || e.key === "]") {
        e.preventDefault();
        cycleStation(1);
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        document.getElementById("btn-mute")?.click();
      } else if (e.key.toLowerCase() === "d") {
        e.preventDefault();
        if (state.driveModeOpen) closeDriveMode();
        else openDriveMode();
      }
    });

    // Sticky Mini-Dock Visibility Observer
    const deckEl = document.getElementById("radio-deck");
    if (deckEl && "IntersectionObserver" in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          state.deckVisible = entries[0]?.isIntersecting ?? true;
          updateMiniDockVisibility();
        },
        { threshold: 0.15 }
      );
      obs.observe(deckEl);
    }
    window.addEventListener("resize", updateMiniDockVisibility);
  }

  async function loadRadioCountries() {
    if (state.countriesLoaded) return;
    const select = document.getElementById("filter-country");
    if (!select) return;
    try {
      const res = await fetch("/api/radio/countries");
      if (!res.ok) return;
      const data = await res.json();
      const countries = Array.isArray(data.countries) ? data.countries : [];
      if (countries.length === 0) return;

      state.countriesLoaded = true;
      const previousVal = select.value;
      select.innerHTML = "";
      select.appendChild(el("option", { value: "", text: `All Countries (${countries.length})` }));

      const topCodes = ["US", "GB", "CA", "AU", "DE", "FR", "MX", "BR", "IT", "ES", "JP", "NL", "GR", "IE"];
      const byCode = new Map(countries.map((c) => [c.code, c]));
      const topGroup = el("optgroup", { label: "Popular Countries" });
      for (const code of topCodes) {
        const c = byCode.get(code);
        if (c) {
          topGroup.appendChild(
            el("option", {
              value: c.code,
              text: `${c.name} (${c.stationCount.toLocaleString()})`,
            })
          );
        }
      }
      select.appendChild(topGroup);

      const allGroup = el("optgroup", { label: "All Countries (A–Z)" });
      for (const c of countries) {
        allGroup.appendChild(
          el("option", {
            value: c.code,
            text: `${c.name} (${c.stationCount.toLocaleString()})`,
          })
        );
      }
      select.appendChild(allGroup);

      if (previousVal) select.value = previousVal;
    } catch {
      // Keep fallback static options
    }
  }

  /* ---------- Bootstrap ---------- */

  async function bootstrap() {
    loadPersistedState();
    wireControls();
    renderPlaylistUI();
    renderRecentList();
    checkIncomingHashPlaylist();
    loadRadioCountries();

    // Restore saved location if user previously picked a city on Front Page or Radio
    const savedLocRaw = readStorage(STORAGE_KEYS.location);
    if (savedLocRaw) {
      try {
        const parsed = JSON.parse(savedLocRaw);
        if (
          parsed &&
          typeof parsed.city === "string" &&
          typeof parsed.latitude === "number" &&
          typeof parsed.longitude === "number"
        ) {
          state.location = parsed;
          state.isLocationOverride = true;
          updateLocationLabels();
        }
      } catch {
        // Ignore
      }
    }

    try {
      const res = await fetch("/api/telemetry");
      if (res.ok) {
        const edgeData = await res.json();
        const edgeNode = document.getElementById("utility-edge-node");
        if (edgeNode && edgeData?.network?.colo) {
          edgeNode.textContent = `EDGE: ${edgeData.network.colo}`;
        }
        if (!state.location && edgeData?.location) {
          state.location = edgeData.location;
          updateLocationLabels();
        }
      }
    } catch {
      // Fallback gracefully
    }

    await loadLocalStations();
  }

  bootstrap();
})();
