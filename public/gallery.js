(() => {
  "use strict";

  const THEME_KEY = "remlaplabs_theme_v1";
  const DRIFT_INTERVAL_MS = 6000;

  const state = {
    theme: "light",
    album: null,
    filtered: [],
    mode: "editorial", // "editorial" | "lighttable" | "reel"
    orientation: "all",
    year: "all",
    sort: "newest", // "newest" | "oldest" | "shuffle"
    shuffleSeed: [],
    heroIndex: 0,
    tiltSeed: 1,
    lightboxIndex: -1,
    slideshowTimer: null,
    isZoomed: false,
    reelGlideTimer: null,
    touchStartX: 0,
    touchStartY: 0,
    revealObserver: null,
  };

  /* ---------- Utilities ---------- */

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore blocked storage
    }
  }

  function formatDate(iso) {
    if (!iso) return "Undated";
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return "Undated";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(ts));
  }

  function padPlate(num) {
    return String(num).padStart(2, "0");
  }

  function shuffleArray(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /* ---------- Theme & Roadmap Modal ---------- */

  function applyTheme(nextTheme, persist = false) {
    state.theme = nextTheme;
    document.documentElement.setAttribute("data-theme", nextTheme);
    const btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.textContent = nextTheme === "dark" ? "Light" : "Dark";
    if (persist) writeStorage(THEME_KEY, nextTheme);
  }

  function initThemeAndRoadmap() {
    const savedTheme = readStorage(THEME_KEY);
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(
      savedTheme === "dark" || savedTheme === "light" ? savedTheme : prefersDark ? "dark" : "light"
    );

    const themeBtn = document.getElementById("theme-toggle-btn");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        applyTheme(state.theme === "dark" ? "light" : "dark", true);
      });
    }

    const modal = document.getElementById("roadmap-modal");
    const closeBtn = document.getElementById("close-roadmap-modal");
    const closeModal = () => modal && modal.classList.remove("is-open");

    document.querySelectorAll(".roadmap-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!modal) return;
        const target = btn.getAttribute("data-roadmap");
        modal.querySelectorAll(".roadmap-item").forEach((item) => {
          item.classList.toggle("is-highlighted", item.getAttribute("data-roadmap-item") === target);
        });
        modal.classList.add("is-open");
      });
    });

    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal();
      });
    }
  }

  /* ---------- Filtering & Sorting ---------- */

  function recomputeFiltered() {
    if (!state.album) {
      state.filtered = [];
      return;
    }

    const source = state.sort === "shuffle" ? state.shuffleSeed : state.album.photos;
    const list = source.filter((photo) => {
      if (state.orientation !== "all" && photo.orientation !== state.orientation) return false;
      if (state.year !== "all" && String(photo.year) !== String(state.year)) return false;
      return true;
    });

    if (state.sort === "newest") {
      list.sort((a, b) => (Date.parse(b.takenAt || "") || 0) - (Date.parse(a.takenAt || "") || 0));
    } else if (state.sort === "oldest") {
      list.sort((a, b) => (Date.parse(a.takenAt || "") || 0) - (Date.parse(b.takenAt || "") || 0));
    }

    state.filtered = list;

    const dot = document.getElementById("filter-active-dot");
    if (dot) {
      dot.hidden = state.orientation === "all" && state.year === "all" && state.sort === "newest";
    }
  }

  /* ---------- Hero Showcase ---------- */

  function pickInitialHeroIndex(photos) {
    const landscapeIdx = photos.findIndex((p) => p.orientation === "landscape");
    return landscapeIdx >= 0 ? landscapeIdx : 0;
  }

  function renderHero(index) {
    const photos = state.filtered.length ? state.filtered : state.album?.photos || [];
    if (!photos.length) return;

    const safeIdx = ((index % photos.length) + photos.length) % photos.length;
    state.heroIndex = safeIdx;
    const photo = photos[safeIdx];

    const backdrop = document.getElementById("hero-backdrop");
    const img = document.getElementById("hero-image");
    const plateBadge = document.getElementById("hero-plate-badge");
    const dateLabel = document.getElementById("hero-date-label");
    const dimsTag = document.getElementById("hero-dims-tag");

    if (backdrop) backdrop.style.backgroundImage = `url("${photo.thumbUrl}")`;
    if (plateBadge) plateBadge.textContent = `PLATE ${padPlate(safeIdx + 1)} / ${padPlate(photos.length)}`;
    if (dateLabel) dateLabel.textContent = formatDate(photo.takenAt);
    if (dimsTag) dimsTag.textContent = `${photo.width} × ${photo.height} · ${photo.orientation.toUpperCase()}`;

    if (img) {
      img.classList.remove("is-loaded");
      img.onload = () => img.classList.add("is-loaded");
      img.src = photo.mediumUrl;
      img.alt = `Featured plate ${safeIdx + 1} (${formatDate(photo.takenAt)})`;
      if (img.complete && img.naturalWidth > 0) img.classList.add("is-loaded");
    }
  }

  /* ---------- Header & Filter Pills ---------- */

  function renderYearPills(years) {
    const row = document.getElementById("year-filter-row");
    const container = document.getElementById("year-pills");
    if (!row || !container) return;

    if (!years || years.length === 0) {
      row.hidden = true;
      return;
    }

    row.hidden = false;
    container.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = `filter-pill${state.year === "all" ? " is-active" : ""}`;
    allBtn.dataset.year = "all";
    allBtn.textContent = "All Chapters";
    container.appendChild(allBtn);

    for (const yr of years) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `filter-pill${String(state.year) === String(yr) ? " is-active" : ""}`;
      btn.dataset.year = String(yr);
      btn.textContent = String(yr);
      container.appendChild(btn);
    }
  }

  function renderAlbumHeader(album) {
    const utilityCount = document.getElementById("utility-photo-count");
    const mastheadTitle = document.getElementById("masthead-album-title");
    const mastheadSpan = document.getElementById("masthead-album-span");
    const heading = document.getElementById("gallery-heading");
    const subtitle = document.getElementById("hero-subtitle");
    const albumLink = document.getElementById("open-album-link");

    const spanText =
      album.years.length >= 2
        ? `${album.years[album.years.length - 1]} – ${album.years[0]}`
        : album.years[0]
          ? String(album.years[0])
          : "Archive";

    if (utilityCount) utilityCount.textContent = `${album.counts.total} PLATES`;
    if (mastheadTitle) mastheadTitle.textContent = album.title || "Photo Gallery";
    if (mastheadSpan) mastheadSpan.textContent = `${spanText} · Live Google Photos sync`;
    if (heading) heading.textContent = album.title || "Photo Gallery";
    if (subtitle) {
      subtitle.textContent = `${album.counts.total} curated plates spanning ${spanText}. Browse by Editorial Spreads, scatter prints on the Darkroom Light Table, or glide through the 35mm Cinema Reel.`;
    }
    if (albumLink && album.sourceUrl) albumLink.href = album.sourceUrl;

    const setCount = (id, val) => {
      const node = document.getElementById(id);
      if (node) node.textContent = String(val);
    };
    setCount("count-all", album.counts.total);
    setCount("count-landscape", album.counts.landscape);
    setCount("count-portrait", album.counts.portrait);
    setCount("count-square", album.counts.square);

    renderYearPills(album.years);
  }

  /* ---------- Mode 1: Editorial Spreads ---------- */

  function createPlateCard(photo, globalIdx, eager = false, showCaption = true) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "plate-card";
    card.setAttribute(
      "aria-label",
      `Inspect plate ${globalIdx + 1}, taken ${formatDate(photo.takenAt)}`
    );
    card.addEventListener("click", () => openLightbox(globalIdx));

    const media = document.createElement("div");
    media.className = "plate-media";

    const img = document.createElement("img");
    img.className = "photo-img";
    img.src = photo.mediumUrl;
    img.alt = `Plate ${globalIdx + 1} (${formatDate(photo.takenAt)})`;
    img.loading = eager ? "eager" : "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("load", () => img.classList.add("is-loaded"));
    if (img.complete && img.naturalWidth > 0) img.classList.add("is-loaded");

    media.appendChild(img);
    card.appendChild(media);

    if (showCaption) {
      const cap = document.createElement("div");
      cap.className = "plate-caption";
      const num = document.createElement("span");
      num.className = "plate-caption-num";
      num.textContent = `PLATE ${padPlate(globalIdx + 1)}`;
      const date = document.createElement("span");
      date.textContent = formatDate(photo.takenAt);
      cap.appendChild(num);
      cap.appendChild(date);
      card.appendChild(cap);
    }

    return card;
  }

  function renderEditorialMode(stage, photos) {
    const flow = document.createElement("div");
    flow.className = "editorial-flow";

    // Group into year chapters when ordered chronologically
    const useChapters = state.sort !== "shuffle" && state.year === "all";
    const chapters = [];

    if (useChapters) {
      const map = new Map();
      photos.forEach((photo, idx) => {
        const key = photo.year ? String(photo.year) : "Undated";
        if (!map.has(key)) map.set(key, []);
        map.get(key).push({ photo, idx });
      });
      for (const [label, items] of map.entries()) {
        chapters.push({ label, items });
      }
    } else {
      chapters.push({
        label: state.sort === "shuffle" ? "Shuffled Sequence" : String(state.year),
        items: photos.map((photo, idx) => ({ photo, idx })),
      });
    }

    let spreadCounter = 0;

    for (const chapter of chapters) {
      const section = document.createElement("div");
      section.className = "year-chapter";

      const header = document.createElement("div");
      header.className = "chapter-header";

      const yr = document.createElement("h3");
      yr.className = "chapter-year";
      yr.textContent = chapter.label;

      const meta = document.createElement("span");
      meta.className = "chapter-meta";
      meta.textContent = `${chapter.items.length} ${chapter.items.length === 1 ? "Plate" : "Plates"}`;

      header.appendChild(yr);
      header.appendChild(meta);
      section.appendChild(header);

      // Chunk chapter items into rhythmic magazine spreads:
      // Spotlight (1) -> Asymmetric (3) -> Diptych (2) -> Triptych (3)
      const items = chapter.items;
      let cursor = 0;

      while (cursor < items.length) {
        const remaining = items.length - cursor;
        const pattern = spreadCounter % 4;
        const spread = document.createElement("div");
        spread.className = "editorial-spread";

        if (remaining === 1 || (pattern === 0 && remaining >= 1 && items[cursor].photo.orientation === "landscape")) {
          // Spotlight spread with museum plaque
          const entry = items[cursor];
          spread.classList.add("spread--spotlight");
          spread.appendChild(createPlateCard(entry.photo, entry.idx, entry.idx < 4, false));

          const plaque = document.createElement("div");
          plaque.className = "spotlight-plaque";

          const top = document.createElement("div");
          const kicker = document.createElement("div");
          kicker.className = "plaque-kicker";
          kicker.textContent = `FEATURED PLATE · ${padPlate(entry.idx + 1)}`;
          const dateEl = document.createElement("div");
          dateEl.className = "plaque-date";
          dateEl.textContent = formatDate(entry.photo.takenAt);
          top.appendChild(kicker);
          top.appendChild(dateEl);

          const specs = document.createElement("div");
          specs.className = "plaque-specs";
          specs.innerHTML = `<span>Resolution: ${entry.photo.width} × ${entry.photo.height}</span><span>Frame: ${entry.photo.orientation.toUpperCase()}</span>`;

          const cta = document.createElement("button");
          cta.type = "button";
          cta.className = "plaque-cta";
          cta.textContent = "Inspect Full-Res →";
          cta.addEventListener("click", () => openLightbox(entry.idx));

          plaque.appendChild(top);
          plaque.appendChild(specs);
          plaque.appendChild(cta);
          spread.appendChild(plaque);
          cursor += 1;
        } else if (remaining >= 3 && (pattern === 1 || pattern === 0)) {
          // Asymmetric 1 large + 2 stacked
          const lead = items[cursor];
          const stackA = items[cursor + 1];
          const stackB = items[cursor + 2];
          spread.classList.add("spread--asymmetric");
          const flipped = spreadCounter % 2 === 1;
          if (flipped) spread.classList.add("is-flipped");

          const leadCard = createPlateCard(lead.photo, lead.idx, lead.idx < 6, true);
          const stack = document.createElement("div");
          stack.className = "spread-stack";
          stack.appendChild(createPlateCard(stackA.photo, stackA.idx, stackA.idx < 6, true));
          stack.appendChild(createPlateCard(stackB.photo, stackB.idx, stackB.idx < 6, true));

          if (flipped) {
            spread.appendChild(stack);
            spread.appendChild(leadCard);
          } else {
            spread.appendChild(leadCard);
            spread.appendChild(stack);
          }
          cursor += 3;
        } else if (remaining === 2 || pattern === 2) {
          // Balanced Diptych
          spread.classList.add("spread--diptych");
          for (let k = 0; k < 2 && cursor < items.length; k++, cursor++) {
            const entry = items[cursor];
            spread.appendChild(createPlateCard(entry.photo, entry.idx, entry.idx < 6, true));
          }
        } else {
          // Triptych
          spread.classList.add("spread--triptych");
          for (let k = 0; k < 3 && cursor < items.length; k++, cursor++) {
            const entry = items[cursor];
            spread.appendChild(createPlateCard(entry.photo, entry.idx, entry.idx < 6, true));
          }
        }

        if (spreadCounter < 2) {
          spread.classList.add("is-revealed");
        }
        section.appendChild(spread);
        spreadCounter++;
      }

      flow.appendChild(section);
    }

    stage.appendChild(flow);
    observeSpreadReveals();
  }

  function observeSpreadReveals() {
    if (state.revealObserver) state.revealObserver.disconnect();
    const spreads = document.querySelectorAll(".editorial-spread:not(.is-revealed)");
    if (!spreads.length) return;

    if (!("IntersectionObserver" in window)) {
      spreads.forEach((el) => el.classList.add("is-revealed"));
      return;
    }

    state.revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            state.revealObserver.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -40px 0px", threshold: 0.05 }
    );

    spreads.forEach((el) => state.revealObserver.observe(el));
  }

  /* ---------- Mode 2: Darkroom Light Table ---------- */

  function seededTilt(idx, seed) {
    const val = Math.sin((idx + 1) * 12.9898 + seed * 78.233) * 43758.5453;
    const frac = val - Math.floor(val);
    return ((frac - 0.5) * 7.2).toFixed(2); // -3.6deg to +3.6deg
  }

  function renderLightTableMode(stage, photos) {
    const shell = document.createElement("div");
    shell.className = "lighttable-shell";

    const header = document.createElement("div");
    header.className = "lighttable-header";

    const left = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "lighttable-title";
    title.textContent = "Darkroom Light Table";
    const hint = document.createElement("p");
    hint.className = "lighttable-hint";
    hint.textContent = "Hover any matte print to lift it off the table, or click to inspect under the 2× loupe.";
    left.appendChild(title);
    left.appendChild(hint);

    const rescatterBtn = document.createElement("button");
    rescatterBtn.type = "button";
    rescatterBtn.className = "lb-btn";
    rescatterBtn.textContent = "↻ Rescatter Prints";
    rescatterBtn.addEventListener("click", () => {
      state.tiltSeed++;
      state.sort = "shuffle";
      if (state.album) state.shuffleSeed = shuffleArray(state.album.photos);
      renderExhibition();
    });

    header.appendChild(left);
    header.appendChild(rescatterBtn);
    shell.appendChild(header);

    const grid = document.createElement("div");
    grid.className = "lighttable-grid";

    photos.forEach((photo, idx) => {
      const print = document.createElement("button");
      print.type = "button";
      print.className = "polaroid-print";
      print.style.setProperty("--tilt", `${seededTilt(idx, state.tiltSeed)}deg`);
      print.setAttribute("aria-label", `Pick up print ${idx + 1}, taken ${formatDate(photo.takenAt)}`);
      print.addEventListener("click", () => openLightbox(idx));

      const wrap = document.createElement("div");
      wrap.className = "polaroid-photo-wrap";
      wrap.style.aspectRatio = `${photo.width} / ${photo.height}`;

      const img = document.createElement("img");
      img.className = "photo-img";
      img.src = photo.thumbUrl;
      img.alt = `Print ${idx + 1} (${formatDate(photo.takenAt)})`;
      img.loading = idx < 8 ? "eager" : "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("load", () => img.classList.add("is-loaded"));
      if (img.complete && img.naturalWidth > 0) img.classList.add("is-loaded");

      wrap.appendChild(img);

      const meta = document.createElement("div");
      meta.className = "polaroid-meta";
      const num = document.createElement("span");
      num.className = "polaroid-plate";
      num.textContent = `#${padPlate(idx + 1)}`;
      const date = document.createElement("span");
      date.textContent = formatDate(photo.takenAt);
      meta.appendChild(num);
      meta.appendChild(date);

      print.appendChild(wrap);
      print.appendChild(meta);
      grid.appendChild(print);
    });

    shell.appendChild(grid);
    stage.appendChild(shell);
  }

  /* ---------- Mode 3: 35mm Cinema Reel ---------- */

  function stopReelGlide() {
    if (state.reelGlideTimer) {
      clearInterval(state.reelGlideTimer);
      state.reelGlideTimer = null;
    }
  }

  function renderReelMode(stage, photos) {
    stopReelGlide();

    const shell = document.createElement("div");
    shell.className = "reel-shell";

    const topbar = document.createElement("div");
    topbar.className = "reel-topbar";

    const title = document.createElement("div");
    title.className = "reel-title";
    title.textContent = `35MM CONTACT REEL · ${photos.length} FRAMES`;

    const controls = document.createElement("div");
    controls.className = "reel-controls";

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "lb-btn";
    prevBtn.textContent = "‹ Scroll Left";

    const glideBtn = document.createElement("button");
    glideBtn.type = "button";
    glideBtn.className = "lb-btn";
    glideBtn.textContent = "▶ Auto-Glide";

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "lb-btn";
    nextBtn.textContent = "Scroll Right ›";

    controls.appendChild(prevBtn);
    controls.appendChild(glideBtn);
    controls.appendChild(nextBtn);
    topbar.appendChild(title);
    topbar.appendChild(controls);

    const topSprockets = document.createElement("div");
    topSprockets.className = "reel-sprockets";

    const track = document.createElement("div");
    track.className = "reel-track";

    photos.forEach((photo, idx) => {
      const frame = document.createElement("button");
      frame.type = "button";
      frame.className = "reel-frame";
      frame.setAttribute("aria-label", `Inspect reel frame ${idx + 1}`);
      frame.addEventListener("click", () => openLightbox(idx));

      const media = document.createElement("div");
      media.className = "reel-frame-media";

      const img = document.createElement("img");
      img.className = "photo-img";
      img.src = photo.thumbUrl;
      img.alt = `Frame ${idx + 1} (${formatDate(photo.takenAt)})`;
      img.loading = idx < 6 ? "eager" : "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("load", () => img.classList.add("is-loaded"));
      if (img.complete && img.naturalWidth > 0) img.classList.add("is-loaded");

      media.appendChild(img);

      const meta = document.createElement("div");
      meta.className = "reel-frame-meta";
      const code = document.createElement("span");
      code.className = "reel-frame-code";
      code.textContent = `EXP ${padPlate(idx + 1)}A`;
      const date = document.createElement("span");
      date.textContent = formatDate(photo.takenAt);
      meta.appendChild(code);
      meta.appendChild(date);

      frame.appendChild(media);
      frame.appendChild(meta);
      track.appendChild(frame);
    });

    const bottomSprockets = document.createElement("div");
    bottomSprockets.className = "reel-sprockets";

    // Smooth vertical-wheel to horizontal-reel scrolling
    track.addEventListener(
      "wheel",
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          track.scrollLeft += e.deltaY * 1.15;
        }
      },
      { passive: false }
    );

    prevBtn.addEventListener("click", () => {
      track.scrollBy({ left: -520, behavior: "smooth" });
    });
    nextBtn.addEventListener("click", () => {
      track.scrollBy({ left: 520, behavior: "smooth" });
    });
    glideBtn.addEventListener("click", () => {
      if (state.reelGlideTimer) {
        stopReelGlide();
        glideBtn.textContent = "▶ Auto-Glide";
        glideBtn.classList.remove("is-playing");
      } else {
        glideBtn.textContent = "❚❚ Gliding";
        glideBtn.classList.add("is-playing");
        state.reelGlideTimer = window.setInterval(() => {
          if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 4) {
            track.scrollLeft = 0;
          } else {
            track.scrollLeft += 1.5;
          }
        }, 16);
      }
    });

    shell.appendChild(topbar);
    shell.appendChild(topSprockets);
    shell.appendChild(track);
    shell.appendChild(bottomSprockets);
    stage.appendChild(shell);
  }

  /* ---------- Main Exhibition Render ---------- */

  function renderExhibition() {
    const stage = document.getElementById("exhibition-stage");
    const emptyEl = document.getElementById("gallery-empty");
    const showingEl = document.getElementById("gallery-showing-label");
    if (!stage) return;

    stopReelGlide();
    recomputeFiltered();
    const photos = state.filtered;

    if (showingEl) {
      const total = state.album ? state.album.counts.total : 0;
      showingEl.textContent =
        photos.length === total
          ? `${total} plates`
          : `${photos.length} of ${total} plates`;
    }

    stage.innerHTML = "";

    if (photos.length === 0) {
      if (emptyEl) emptyEl.hidden = !state.album;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    if (state.mode === "lighttable") {
      renderLightTableMode(stage, photos);
    } else if (state.mode === "reel") {
      renderReelMode(stage, photos);
    } else {
      renderEditorialMode(stage, photos);
    }
  }

  /* ---------- Full-Screen Ambient Lightbox & 2x Loupe ---------- */

  function resetZoom() {
    state.isZoomed = false;
    const imgEl = document.getElementById("lb-image");
    const zoomBtn = document.getElementById("lb-zoom-btn");
    if (imgEl) {
      imgEl.classList.remove("is-zoomed");
      imgEl.style.transformOrigin = "center center";
    }
    if (zoomBtn) {
      zoomBtn.classList.remove("is-active");
      zoomBtn.textContent = "⊕ 2× Loupe";
    }
  }

  function toggleZoom(e) {
    const imgEl = document.getElementById("lb-image");
    const zoomBtn = document.getElementById("lb-zoom-btn");
    if (!imgEl) return;

    if (state.slideshowTimer) stopSlideshow();
    state.isZoomed = !state.isZoomed;
    imgEl.classList.toggle("is-zoomed", state.isZoomed);
    if (zoomBtn) {
      zoomBtn.classList.toggle("is-active", state.isZoomed);
      zoomBtn.textContent = state.isZoomed ? "⊖ 1× Fit" : "⊕ 2× Loupe";
    }

    if (state.isZoomed && e && typeof e.clientX === "number") {
      updateZoomOrigin(e);
    } else {
      imgEl.style.transformOrigin = "center center";
    }
  }

  function updateZoomOrigin(e) {
    if (!state.isZoomed) return;
    const imgEl = document.getElementById("lb-image");
    if (!imgEl) return;
    const rect = imgEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    imgEl.style.transformOrigin = `${xPct.toFixed(1)}% ${yPct.toFixed(1)}%`;
  }

  function preloadPhoto(idx) {
    if (!state.filtered.length) return;
    const wrapped = (idx + state.filtered.length) % state.filtered.length;
    const photo = state.filtered[wrapped];
    if (!photo) return;
    const pre = new Image();
    pre.referrerPolicy = "no-referrer";
    pre.src = photo.fullUrl;
  }

  function renderFilmstrip() {
    const strip = document.getElementById("lb-filmstrip");
    if (!strip) return;
    strip.innerHTML = "";

    state.filtered.forEach((photo, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `filmstrip-thumb${idx === state.lightboxIndex ? " is-active" : ""}`;
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", idx === state.lightboxIndex ? "true" : "false");
      btn.setAttribute("aria-label", `View plate ${idx + 1}`);
      btn.addEventListener("click", () => showLightboxPhoto(idx));

      const img = document.createElement("img");
      img.src = `${photo.baseUrl}=w160-no`;
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      btn.appendChild(img);
      strip.appendChild(btn);
    });
  }

  function updateFilmstripActive() {
    const strip = document.getElementById("lb-filmstrip");
    if (!strip) return;
    strip.querySelectorAll(".filmstrip-thumb").forEach((el, idx) => {
      const active = idx === state.lightboxIndex;
      el.classList.toggle("is-active", active);
      el.setAttribute("aria-selected", active ? "true" : "false");
      if (active) el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    });
  }

  function showLightboxPhoto(index) {
    if (!state.filtered.length) return;
    resetZoom();

    const wrapped = (index + state.filtered.length) % state.filtered.length;
    state.lightboxIndex = wrapped;
    const photo = state.filtered[wrapped];

    const ambientBg = document.getElementById("lb-ambient-bg");
    const counterEl = document.getElementById("lb-counter");
    const dateEl = document.getElementById("lb-date");
    const dimsEl = document.getElementById("lb-dims");
    const downloadEl = document.getElementById("lb-download-btn");
    const imgEl = document.getElementById("lb-image");
    const spinnerEl = document.getElementById("lb-spinner");

    if (ambientBg) ambientBg.style.backgroundImage = `url("${photo.thumbUrl}")`;
    if (counterEl) {
      counterEl.textContent = `PLATE ${padPlate(wrapped + 1)} / ${padPlate(state.filtered.length)}`;
    }
    if (dateEl) dateEl.textContent = formatDate(photo.takenAt);
    if (dimsEl) {
      const orient = photo.orientation.charAt(0).toUpperCase() + photo.orientation.slice(1);
      dimsEl.textContent = `${photo.width} × ${photo.height} · ${orient}`;
    }
    if (downloadEl) downloadEl.href = photo.downloadUrl;

    if (imgEl) {
      imgEl.classList.remove("is-drifting");
      imgEl.classList.add("is-loading");
      if (spinnerEl) spinnerEl.classList.add("is-visible");
      imgEl.alt = `Plate ${wrapped + 1} (${formatDate(photo.takenAt)})`;
      imgEl.onload = () => {
        imgEl.classList.remove("is-loading");
        if (spinnerEl) spinnerEl.classList.remove("is-visible");
        if (state.slideshowTimer) {
          void imgEl.offsetWidth;
          imgEl.classList.add("is-drifting");
        }
      };
      imgEl.onerror = () => {
        imgEl.classList.remove("is-loading");
        if (spinnerEl) spinnerEl.classList.remove("is-visible");
      };
      imgEl.src = photo.fullUrl;
    }

    updateFilmstripActive();
    preloadPhoto(wrapped + 1);
    preloadPhoto(wrapped - 1);
  }

  function openLightbox(index, autoPlay = false) {
    const lb = document.getElementById("lightbox");
    if (!lb || !state.filtered.length) return;
    lb.hidden = false;
    document.body.style.overflow = "hidden";
    renderFilmstrip();
    showLightboxPhoto(index);
    if (autoPlay) startSlideshow();
  }

  function closeLightbox() {
    const lb = document.getElementById("lightbox");
    if (!lb) return;
    stopSlideshow();
    resetZoom();
    lb.hidden = true;
    document.body.style.overflow = "";
    state.lightboxIndex = -1;
  }

  function startSlideshow() {
    stopSlideshow();
    resetZoom();
    const btn = document.getElementById("lb-slideshow-btn");
    const bar = document.getElementById("lb-progress-bar");
    const imgEl = document.getElementById("lb-image");
    if (btn) {
      btn.textContent = "❚❚ Drifting";
      btn.classList.add("is-playing");
    }
    if (bar) bar.classList.add("is-running");
    if (imgEl) {
      imgEl.classList.remove("is-drifting");
      void imgEl.offsetWidth;
      imgEl.classList.add("is-drifting");
    }
    state.slideshowTimer = window.setInterval(() => {
      showLightboxPhoto(state.lightboxIndex + 1);
    }, DRIFT_INTERVAL_MS);
  }

  function stopSlideshow() {
    if (state.slideshowTimer) {
      clearInterval(state.slideshowTimer);
      state.slideshowTimer = null;
    }
    const btn = document.getElementById("lb-slideshow-btn");
    const bar = document.getElementById("lb-progress-bar");
    const imgEl = document.getElementById("lb-image");
    if (btn) {
      btn.textContent = "✦ Drift";
      btn.classList.remove("is-playing");
    }
    if (bar) bar.classList.remove("is-running");
    if (imgEl) imgEl.classList.remove("is-drifting");
  }

  function toggleSlideshow() {
    if (state.slideshowTimer) stopSlideshow();
    else startSlideshow();
  }

  /* ---------- Data Fetching ---------- */

  async function loadGallery(bypassCache = false) {
    const skeleton = document.getElementById("gallery-skeleton");
    const errorBox = document.getElementById("gallery-error");
    const errorMsg = document.getElementById("gallery-error-msg");
    const refreshBtn = document.getElementById("gallery-refresh-btn");

    if (errorBox) errorBox.hidden = true;
    if (!state.album && skeleton) skeleton.hidden = false;
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "↻ Syncing…";
    }

    try {
      const endpoint = bypassCache ? "/api/gallery?refresh=1" : "/api/gallery";
      const res = await fetch(endpoint, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !Array.isArray(data.photos)) throw new Error("Invalid gallery payload");

      state.album = data;
      state.shuffleSeed = shuffleArray(data.photos);

      if (skeleton) skeleton.hidden = true;
      renderAlbumHeader(data);
      renderExhibition();
      renderHero(pickInitialHeroIndex(state.filtered));
    } catch (err) {
      if (skeleton) skeleton.hidden = true;
      if (errorBox) errorBox.hidden = false;
      if (errorMsg) {
        errorMsg.textContent =
          err instanceof Error
            ? `Could not sync album (${err.message}). Please try again.`
            : "Could not sync album. Please try again.";
      }
    } finally {
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "↻ Sync";
      }
    }
  }

  /* ---------- Event Wiring ---------- */

  function initControls() {
    // Mode switcher tabs
    document.querySelectorAll(".mode-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const nextMode = tab.dataset.mode || "editorial";
        if (nextMode === state.mode) return;
        state.mode = nextMode;
        document.querySelectorAll(".mode-tab").forEach((el) => {
          const active = el === tab;
          el.classList.toggle("is-active", active);
          el.setAttribute("aria-selected", active ? "true" : "false");
        });
        renderExhibition();
      });
    });

    // Hero buttons
    const inspectHero = () => {
      if (state.filtered.length) openLightbox(state.heroIndex);
    };
    const heroFrameBtn = document.getElementById("hero-frame-btn");
    const heroInspectBtn = document.getElementById("hero-inspect-btn");
    const heroSurpriseBtn = document.getElementById("hero-surprise-btn");
    const startDriftBtn = document.getElementById("start-drift-btn");

    if (heroFrameBtn) heroFrameBtn.addEventListener("click", inspectHero);
    if (heroInspectBtn) heroInspectBtn.addEventListener("click", inspectHero);
    if (heroSurpriseBtn) {
      heroSurpriseBtn.addEventListener("click", () => {
        if (!state.filtered.length) return;
        const next = Math.floor(Math.random() * state.filtered.length);
        renderHero(next === state.heroIndex ? next + 1 : next);
      });
    }
    if (startDriftBtn) {
      startDriftBtn.addEventListener("click", () => {
        if (state.filtered.length) openLightbox(state.heroIndex, true);
      });
    }

    // Surprise Me random deep dive
    const randomDiveBtn = document.getElementById("random-dive-btn");
    if (randomDiveBtn) {
      randomDiveBtn.addEventListener("click", () => {
        if (!state.filtered.length) return;
        const pick = Math.floor(Math.random() * state.filtered.length);
        openLightbox(pick);
      });
    }

    // Collapsible filter drawer
    const toggleFiltersBtn = document.getElementById("toggle-filters-btn");
    const filterDrawer = document.getElementById("filter-drawer");
    if (toggleFiltersBtn && filterDrawer) {
      toggleFiltersBtn.addEventListener("click", () => {
        const willOpen = filterDrawer.hidden;
        filterDrawer.hidden = !willOpen;
        toggleFiltersBtn.classList.toggle("is-active", willOpen);
        toggleFiltersBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      });
    }

    // Orientation pills
    const orientContainer = document.getElementById("orientation-pills");
    if (orientContainer) {
      orientContainer.addEventListener("click", (e) => {
        const btn = e.target.closest(".filter-pill");
        if (!btn) return;
        state.orientation = btn.dataset.orientation || "all";
        orientContainer.querySelectorAll(".filter-pill").forEach((p) => {
          p.classList.toggle("is-active", p === btn);
        });
        renderExhibition();
        if (state.filtered.length) renderHero(0);
      });
    }

    // Year pills
    const yearContainer = document.getElementById("year-pills");
    if (yearContainer) {
      yearContainer.addEventListener("click", (e) => {
        const btn = e.target.closest(".filter-pill");
        if (!btn) return;
        state.year = btn.dataset.year || "all";
        yearContainer.querySelectorAll(".filter-pill").forEach((p) => {
          p.classList.toggle("is-active", p === btn);
        });
        renderExhibition();
        if (state.filtered.length) renderHero(0);
      });
    }

    // Sort controls
    document.querySelectorAll(".sort-group .filter-pill[data-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sort = btn.dataset.sort || "newest";
        document.querySelectorAll(".sort-group .filter-pill").forEach((el) => {
          el.classList.toggle("is-active", el === btn);
        });
        renderExhibition();
      });
    });

    const shuffleBtn = document.getElementById("shuffle-btn");
    if (shuffleBtn) {
      shuffleBtn.addEventListener("click", () => {
        state.sort = "shuffle";
        if (state.album) state.shuffleSeed = shuffleArray(state.album.photos);
        document.querySelectorAll(".sort-group .filter-pill").forEach((el) => {
          el.classList.toggle("is-active", el === shuffleBtn);
        });
        renderExhibition();
      });
    }

    const refreshBtn = document.getElementById("gallery-refresh-btn");
    if (refreshBtn) refreshBtn.addEventListener("click", () => loadGallery(true));

    const retryBtn = document.getElementById("gallery-retry-btn");
    if (retryBtn) retryBtn.addEventListener("click", () => loadGallery(true));

    const resetFiltersBtn = document.getElementById("reset-filters-btn");
    if (resetFiltersBtn) {
      resetFiltersBtn.addEventListener("click", () => {
        state.orientation = "all";
        state.year = "all";
        state.sort = "newest";
        document.querySelectorAll("#orientation-pills .filter-pill").forEach((p) => {
          p.classList.toggle("is-active", p.dataset.orientation === "all");
        });
        document.querySelectorAll("#year-pills .filter-pill").forEach((p) => {
          p.classList.toggle("is-active", p.dataset.year === "all");
        });
        document.querySelectorAll(".sort-group .filter-pill").forEach((p) => {
          p.classList.toggle("is-active", p.dataset.sort === "newest");
        });
        renderExhibition();
      });
    }

    // Lightbox controls
    const closeBtn = document.getElementById("lb-close-btn");
    const prevBtn = document.getElementById("lb-prev-btn");
    const nextBtn = document.getElementById("lb-next-btn");
    const lbSlideshowBtn = document.getElementById("lb-slideshow-btn");
    const lbZoomBtn = document.getElementById("lb-zoom-btn");
    const lbImage = document.getElementById("lb-image");
    const lbStage = document.getElementById("lb-stage");

    if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
    if (prevBtn) prevBtn.addEventListener("click", () => showLightboxPhoto(state.lightboxIndex - 1));
    if (nextBtn) nextBtn.addEventListener("click", () => showLightboxPhoto(state.lightboxIndex + 1));
    if (lbSlideshowBtn) lbSlideshowBtn.addEventListener("click", toggleSlideshow);
    if (lbZoomBtn) lbZoomBtn.addEventListener("click", () => toggleZoom());
    if (lbImage) {
      lbImage.addEventListener("click", (e) => toggleZoom(e));
      lbImage.addEventListener("mousemove", (e) => updateZoomOrigin(e));
    }

    if (lbStage) {
      lbStage.addEventListener("click", (e) => {
        if (e.target === lbStage) closeLightbox();
      });
      lbStage.addEventListener(
        "touchstart",
        (e) => {
          if (e.touches.length !== 1) return;
          state.touchStartX = e.touches[0].clientX;
          state.touchStartY = e.touches[0].clientY;
        },
        { passive: true }
      );
      lbStage.addEventListener(
        "touchend",
        (e) => {
          if (e.changedTouches.length !== 1 || state.isZoomed) return;
          const dx = e.changedTouches[0].clientX - state.touchStartX;
          const dy = e.changedTouches[0].clientY - state.touchStartY;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            if (dx < 0) showLightboxPhoto(state.lightboxIndex + 1);
            else showLightboxPhoto(state.lightboxIndex - 1);
          }
        },
        { passive: true }
      );
    }

    document.addEventListener("keydown", (e) => {
      const lb = document.getElementById("lightbox");
      if (!lb || lb.hidden) return;
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowRight") showLightboxPhoto(state.lightboxIndex + 1);
      else if (e.key === "ArrowLeft") showLightboxPhoto(state.lightboxIndex - 1);
      else if (e.key === " ") {
        e.preventDefault();
        toggleSlideshow();
      } else if (e.key.toLowerCase() === "z") {
        toggleZoom();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initThemeAndRoadmap();
    initControls();
    loadGallery(false);
  });
})();
