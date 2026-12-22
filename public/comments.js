(() => {
  "use strict";

  const THEME_STORAGE_KEY = "remlaplabs_theme_v1";
  const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
  const PAGE_SIZE = 20;

  const AVATAR_PALETTE = [
    "#b83d1b",
    "#125d47",
    "#1a4778",
    "#8f530d",
    "#6b3fa0",
    "#9c3652",
    "#2f6f73",
    "#4c5c2d",
  ];

  const state = {
    theme: "light",
    isModerator: false,
    moderatorConfigured: true,
    mediaFilter: "all",
    visibilityFilter: "visible",
    entries: [],
    total: 0,
    hasMore: false,
    offset: 0,
    counts: { visible: 0, hidden: 0 },

    // Composer state
    mediaMode: "none", // "none" | "audio" | "video"
    isRolledSillyName: false,
    stagedFile: null,
    stagedKind: null, // "audio" | "video"
    stagedDurationMs: null,
    stagedPreviewUrl: null,

    // Recording state
    mediaRecorder: null,
    mediaStream: null,
    recordedChunks: [],
    recordStartedAt: 0,
    recordTimerId: null,
    audioContext: null,
    meterRafId: null,
  };

  // ---------- Helpers ----------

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
      // ignore storage errors
    }
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatDuration(ms) {
    if (!ms || !Number.isFinite(ms)) return "";
    const totalSec = Math.max(1, Math.round(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }

  function formatRelativeTime(iso) {
    const date = new Date(iso);
    const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (diffSec < 45) return "just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 86400 * 14) return `${Math.floor(diffSec / 86400)}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function getAvatarStyle(name) {
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    const color = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
    const words = name.trim().split(/\s+/).filter(Boolean);
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[1][0]}`.toUpperCase()
        : name.trim().slice(0, 2).toUpperCase() || "?";
    return { color, initials };
  }

  function showFeedback(el, message, type) {
    if (!el) return;
    el.textContent = message;
    el.className = `form-feedback ${type === "success" ? "is-success" : "is-error"}`;
    el.hidden = false;
  }

  function clearFeedback(el) {
    if (!el) return;
    el.hidden = true;
    el.textContent = "";
  }

  // ---------- Theme & Modals ----------

  function applyTheme(nextTheme, persist) {
    state.theme = nextTheme;
    document.documentElement.setAttribute("data-theme", nextTheme);
    const btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.textContent = nextTheme === "dark" ? "Light" : "Dark";
    if (persist) writeStorage(THEME_STORAGE_KEY, nextTheme);
  }

  function initTheme() {
    const saved = readStorage(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") {
      applyTheme(saved, false);
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      applyTheme("dark", false);
    } else {
      applyTheme("light", false);
    }

    document.getElementById("theme-toggle-btn")?.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark", true);
    });
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("is-open");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("is-open");
  }

  function initModals() {
    document.querySelectorAll(".roadmap-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-roadmap");
        document.querySelectorAll(".roadmap-item").forEach((item) => {
          item.classList.toggle("is-highlighted", item.getAttribute("data-roadmap-item") === target);
        });
        openModal("roadmap-modal");
      });
    });

    document.getElementById("close-roadmap-modal")?.addEventListener("click", () => {
      closeModal("roadmap-modal");
    });

    document.getElementById("close-mod-modal")?.addEventListener("click", () => {
      closeModal("mod-modal");
    });

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) backdrop.classList.remove("is-open");
      });
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        closeModal("roadmap-modal");
        closeModal("mod-modal");
      }
    });
  }

  // ---------- Recording & Media Staging ----------

  function stopActiveRecording(discard) {
    if (state.recordTimerId) {
      window.clearInterval(state.recordTimerId);
      state.recordTimerId = null;
    }
    if (state.meterRafId) {
      window.cancelAnimationFrame(state.meterRafId);
      state.meterRafId = null;
    }
    if (state.audioContext) {
      state.audioContext.close().catch(() => {});
      state.audioContext = null;
    }
    if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
      if (discard) {
        state.mediaRecorder.onstop = null;
      }
      try {
        state.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach((t) => t.stop());
      state.mediaStream = null;
    }

    const audioBtn = document.getElementById("record-audio-btn");
    const audioLabel = document.getElementById("record-audio-label");
    const audioStatus = document.getElementById("audio-rec-status");
    if (audioBtn) audioBtn.classList.remove("is-recording");
    if (audioLabel) audioLabel.textContent = "Record Audio";
    if (audioStatus) audioStatus.hidden = true;

    const videoBtn = document.getElementById("record-video-btn");
    const videoLabel = document.getElementById("record-video-label");
    const videoWrap = document.getElementById("video-live-wrap");
    const livePreview = document.getElementById("video-live-preview");
    if (videoBtn) videoBtn.classList.remove("is-recording");
    if (videoLabel) videoLabel.textContent = "Record Video";
    if (videoWrap) videoWrap.hidden = true;
    if (livePreview) livePreview.srcObject = null;
  }

  function clearStagedMedia() {
    if (state.stagedPreviewUrl) {
      URL.revokeObjectURL(state.stagedPreviewUrl);
      state.stagedPreviewUrl = null;
    }
    state.stagedFile = null;
    state.stagedKind = null;
    state.stagedDurationMs = null;

    const container = document.getElementById("staged-media");
    const audioEl = document.getElementById("staged-audio-preview");
    const videoEl = document.getElementById("staged-video-preview");
    const audioInput = document.getElementById("audio-file-input");
    const videoInput = document.getElementById("video-file-input");

    if (container) container.hidden = true;
    if (audioEl) {
      audioEl.pause();
      audioEl.removeAttribute("src");
      audioEl.hidden = true;
    }
    if (videoEl) {
      videoEl.pause();
      videoEl.removeAttribute("src");
      videoEl.hidden = true;
    }
    if (audioInput) audioInput.value = "";
    if (videoInput) videoInput.value = "";
  }

  function stageMediaFile(file, kind, durationMs) {
    const feedback = document.getElementById("form-feedback");
    clearFeedback(feedback);

    const maxBytes = kind === "video" ? MAX_VIDEO_BYTES : MAX_AUDIO_BYTES;
    if (file.size > maxBytes) {
      const limitMb = Math.round(maxBytes / (1024 * 1024));
      showFeedback(
        feedback,
        `${kind === "video" ? "Video" : "Audio"} is ${formatBytes(file.size)} — max allowed is ${limitMb} MB.`,
        "error"
      );
      return;
    }

    clearStagedMedia();
    state.stagedFile = file;
    state.stagedKind = kind;
    state.stagedDurationMs = durationMs || null;
    state.stagedPreviewUrl = URL.createObjectURL(file);

    const container = document.getElementById("staged-media");
    const metaEl = document.getElementById("staged-media-meta");
    const audioEl = document.getElementById("staged-audio-preview");
    const videoEl = document.getElementById("staged-video-preview");

    const durLabel = durationMs ? ` · ${formatDuration(durationMs)}` : "";
    if (metaEl) {
      metaEl.textContent = `${kind === "video" ? "🎬 Video" : "🎙️ Audio"} · ${formatBytes(file.size)}${durLabel}`;
    }

    if (kind === "audio" && audioEl) {
      audioEl.src = state.stagedPreviewUrl;
      audioEl.hidden = false;
      audioEl.onloadedmetadata = () => {
        if (!state.stagedDurationMs && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          state.stagedDurationMs = Math.round(audioEl.duration * 1000);
          if (metaEl) {
            metaEl.textContent = `🎙️ Audio · ${formatBytes(file.size)} · ${formatDuration(state.stagedDurationMs)}`;
          }
        }
      };
    } else if (kind === "video" && videoEl) {
      videoEl.src = state.stagedPreviewUrl;
      videoEl.hidden = false;
      videoEl.onloadedmetadata = () => {
        if (!state.stagedDurationMs && Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
          state.stagedDurationMs = Math.round(videoEl.duration * 1000);
          if (metaEl) {
            metaEl.textContent = `🎬 Video · ${formatBytes(file.size)} · ${formatDuration(state.stagedDurationMs)}`;
          }
        }
      };
    }

    if (container) container.hidden = false;
  }

  function pickRecorderMime(kind) {
    if (typeof MediaRecorder === "undefined") return "";
    const candidates =
      kind === "video"
        ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
        : ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return "";
  }

  async function toggleRecording(kind) {
    const feedback = document.getElementById("form-feedback");
    clearFeedback(feedback);

    if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
      stopActiveRecording(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      showFeedback(
        feedback,
        "In-browser recording is not supported in this browser. You can still upload an audio or video file!",
        "error"
      );
      return;
    }

    clearStagedMedia();

    try {
      const constraints =
        kind === "video"
          ? {
              video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } },
              audio: true,
            }
          : { audio: true };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      state.mediaStream = stream;
      state.recordedChunks = [];

      const mimeType = pickRecorderMime(kind);
      const recorderOptions = {};
      if (mimeType) recorderOptions.mimeType = mimeType;
      if (kind === "video") {
        recorderOptions.videoBitsPerSecond = 850_000;
        recorderOptions.audioBitsPerSecond = 64_000;
      } else {
        recorderOptions.audioBitsPerSecond = 64_000;
      }

      const recorder = new MediaRecorder(stream, recorderOptions);
      state.mediaRecorder = recorder;
      state.recordStartedAt = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          state.recordedChunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const durationMs = Date.now() - state.recordStartedAt;
        const rawType = recorder.mimeType || (kind === "video" ? "video/webm" : "audio/webm");
        const cleanType = rawType.split(";")[0];
        const ext = cleanType.includes("mp4") ? "mp4" : cleanType.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(state.recordedChunks, { type: cleanType });
        const file = new File([blob], `guestbook-${kind}.${ext}`, { type: cleanType });
        stageMediaFile(file, kind, durationMs);
      };

      recorder.start(250);

      if (kind === "audio") {
        const btn = document.getElementById("record-audio-btn");
        const label = document.getElementById("record-audio-label");
        const statusEl = document.getElementById("audio-rec-status");
        const timerEl = document.getElementById("audio-rec-timer");
        const meterFill = document.getElementById("audio-meter-fill");
        if (btn) btn.classList.add("is-recording");
        if (label) label.textContent = "Stop Recording";
        if (statusEl) statusEl.hidden = false;

        // Live audio level meter
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx && meterFill) {
            const ctx = new AudioCtx();
            state.audioContext = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);
            const tickMeter = () => {
              analyser.getByteTimeDomainData(data);
              let peak = 0;
              for (let i = 0; i < data.length; i += 1) {
                const v = Math.abs(data[i] - 128) / 128;
                if (v > peak) peak = v;
              }
              meterFill.style.width = `${Math.min(100, Math.max(6, Math.round(peak * 180)))}%`;
              state.meterRafId = window.requestAnimationFrame(tickMeter);
            };
            tickMeter();
          }
        } catch {
          // meter is optional
        }

        state.recordTimerId = window.setInterval(() => {
          if (timerEl) timerEl.textContent = formatDuration(Date.now() - state.recordStartedAt);
        }, 250);
      } else {
        const btn = document.getElementById("record-video-btn");
        const label = document.getElementById("record-video-label");
        const wrap = document.getElementById("video-live-wrap");
        const livePreview = document.getElementById("video-live-preview");
        const timerEl = document.getElementById("video-rec-timer");
        if (btn) btn.classList.add("is-recording");
        if (label) label.textContent = "Stop Recording";
        if (wrap) wrap.hidden = false;
        if (livePreview) livePreview.srcObject = stream;

        state.recordTimerId = window.setInterval(() => {
          if (timerEl) timerEl.textContent = formatDuration(Date.now() - state.recordStartedAt);
        }, 250);
      }
    } catch (err) {
      stopActiveRecording(true);
      const msg =
        err && err.name === "NotAllowedError"
          ? `Permission to use your ${kind === "video" ? "camera & microphone" : "microphone"} was denied.`
          : `Could not start ${kind} recording. Check device permissions or upload a file instead.`;
      showFeedback(feedback, msg, "error");
    }
  }

  function setMediaMode(mode) {
    stopActiveRecording(true);
    if (mode !== state.stagedKind) {
      clearStagedMedia();
    }
    state.mediaMode = mode;

    document.querySelectorAll(".media-tab").forEach((tab) => {
      const active = tab.getAttribute("data-mode") === mode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });

    const audioPanel = document.getElementById("panel-audio");
    const videoPanel = document.getElementById("panel-video");
    if (audioPanel) audioPanel.hidden = mode !== "audio";
    if (videoPanel) videoPanel.hidden = mode !== "video";
  }

  // ---------- Moderator UI ----------

  function updateModeratorUI() {
    const triggerBtn = document.getElementById("mod-trigger-btn");
    const triggerLabel = document.getElementById("mod-trigger-label");
    const banner = document.getElementById("mod-banner");
    const visibleCountEl = document.getElementById("mod-count-visible");
    const hiddenCountEl = document.getElementById("mod-count-hidden");

    if (triggerBtn) triggerBtn.classList.toggle("is-mod-active", state.isModerator);
    if (triggerLabel) triggerLabel.textContent = state.isModerator ? "Mod Active" : "Mod";
    if (banner) banner.hidden = !state.isModerator;
    if (visibleCountEl) visibleCountEl.textContent = String(state.counts.visible);
    if (hiddenCountEl) hiddenCountEl.textContent = String(state.counts.hidden);

    const unconfNote = document.getElementById("mod-unconfigured-note");
    const modForm = document.getElementById("mod-login-form");
    if (unconfNote) unconfNote.hidden = state.moderatorConfigured;
    if (modForm) modForm.hidden = !state.moderatorConfigured;
  }

  async function handleModLogin(ev) {
    ev.preventDefault();
    const input = document.getElementById("mod-passphrase");
    const feedback = document.getElementById("mod-feedback");
    const submitBtn = document.getElementById("mod-submit-btn");
    clearFeedback(feedback);

    const passphrase = input ? input.value : "";
    if (!passphrase.trim()) {
      showFeedback(feedback, "Please enter the moderator passphrase.", "error");
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await fetch("/api/comments/mod/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.configured === false) {
          state.moderatorConfigured = false;
          updateModeratorUI();
        }
        showFeedback(feedback, data.error || "Sign-in failed.", "error");
        return;
      }

      state.isModerator = true;
      if (input) input.value = "";
      closeModal("mod-modal");
      updateModeratorUI();
      await loadEntries(true);
    } catch {
      showFeedback(feedback, "Network error while signing in.", "error");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleModLogout() {
    try {
      await fetch("/api/comments/mod/logout", { method: "POST" });
    } catch {
      // ignore
    }
    state.isModerator = false;
    state.visibilityFilter = "visible";
    document.querySelectorAll(".mod-tab").forEach((t) => {
      t.classList.toggle("is-active", t.getAttribute("data-visibility") === "visible");
    });
    updateModeratorUI();
    await loadEntries(true);
  }

  async function moderateEntry(entryId, patch) {
    const res = await fetch(`/api/comments/${encodeURIComponent(entryId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.status === 401) {
      state.isModerator = false;
      updateModeratorUI();
      openModal("mod-modal");
      return;
    }
    if (res.ok) {
      await loadEntries(true);
    }
  }

  async function deleteEntry(entryId) {
    const res = await fetch(`/api/comments/${encodeURIComponent(entryId)}`, {
      method: "DELETE",
    });
    if (res.status === 401) {
      state.isModerator = false;
      updateModeratorUI();
      openModal("mod-modal");
      return;
    }
    if (res.ok) {
      await loadEntries(true);
    }
  }

  // ---------- Feed Rendering ----------

  function buildEntryCard(entry) {
    const card = document.createElement("article");
    card.className = "entry-card";
    if (entry.isPinned) card.classList.add("is-pinned");
    if (entry.isHidden) card.classList.add("is-hidden-entry");

    // Top row
    const top = document.createElement("div");
    top.className = "entry-top";

    const authorRow = document.createElement("div");
    authorRow.className = "entry-author-row";

    const avatar = document.createElement("div");
    avatar.className = "entry-avatar";
    const { color, initials } = getAvatarStyle(entry.authorName);
    avatar.style.backgroundColor = color;
    avatar.textContent = initials;
    avatar.setAttribute("aria-hidden", "true");

    const authorMeta = document.createElement("div");
    authorMeta.className = "entry-author-meta";

    const nameLine = document.createElement("div");
    nameLine.className = "entry-name-line";

    const nameEl = document.createElement("span");
    nameEl.className = "entry-author-name";
    nameEl.textContent = entry.authorName;
    nameLine.appendChild(nameEl);

    if (entry.isSillyName) {
      const sillyBadge = document.createElement("span");
      sillyBadge.className = "entry-badge entry-badge--silly";
      sillyBadge.textContent = "🎲 Silly Alias";
      nameLine.appendChild(sillyBadge);
    }

    if (entry.isPinned) {
      const pinBadge = document.createElement("span");
      pinBadge.className = "entry-badge entry-badge--pinned";
      pinBadge.textContent = "📌 Pinned";
      nameLine.appendChild(pinBadge);
    }

    if (entry.isHidden) {
      const hiddenBadge = document.createElement("span");
      hiddenBadge.className = "entry-badge entry-badge--hidden";
      hiddenBadge.textContent = "Hidden";
      nameLine.appendChild(hiddenBadge);
    }

    const subline = document.createElement("div");
    subline.className = "entry-subline";

    const timeEl = document.createElement("time");
    timeEl.dateTime = entry.createdAt;
    timeEl.title = new Date(entry.createdAt).toLocaleString();
    timeEl.textContent = formatRelativeTime(entry.createdAt);
    subline.appendChild(timeEl);

    if (entry.authorCity) {
      const sep = document.createElement("span");
      sep.textContent = "·";
      const cityEl = document.createElement("span");
      cityEl.textContent = entry.authorCity;
      subline.appendChild(sep);
      subline.appendChild(cityEl);
    }

    authorMeta.appendChild(nameLine);
    authorMeta.appendChild(subline);
    authorRow.appendChild(avatar);
    authorRow.appendChild(authorMeta);
    top.appendChild(authorRow);
    card.appendChild(top);

    // Body text
    if (entry.body) {
      const bodyEl = document.createElement("p");
      bodyEl.className = "entry-body";
      bodyEl.textContent = entry.body;
      card.appendChild(bodyEl);
    }

    // Audio / Video attachment
    if (entry.mediaType !== "none" && entry.mediaUrl) {
      const mediaBox = document.createElement("div");
      mediaBox.className = "entry-media-box";

      const labelRow = document.createElement("div");
      labelRow.className = "entry-media-label";

      const leftLabel = document.createElement("span");
      leftLabel.textContent = entry.mediaType === "video" ? "🎬 VIDEO CLIP" : "🎙️ VOICE / AUDIO";

      const rightLabel = document.createElement("span");
      const dur = entry.mediaDurationMs ? `${formatDuration(entry.mediaDurationMs)} · ` : "";
      rightLabel.textContent = `${dur}${formatBytes(entry.mediaSize)}`;

      labelRow.appendChild(leftLabel);
      labelRow.appendChild(rightLabel);
      mediaBox.appendChild(labelRow);

      if (entry.mediaType === "audio") {
        const audio = document.createElement("audio");
        audio.controls = true;
        audio.preload = "metadata";
        audio.src = entry.mediaUrl;
        mediaBox.appendChild(audio);
      } else if (entry.mediaType === "video") {
        const video = document.createElement("video");
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.src = entry.mediaUrl;
        mediaBox.appendChild(video);
      }

      card.appendChild(mediaBox);
    }

    // Moderator actions
    if (state.isModerator) {
      const modBar = document.createElement("div");
      modBar.className = "entry-mod-bar";

      const pinBtn = document.createElement("button");
      pinBtn.type = "button";
      pinBtn.className = "mod-action-btn";
      pinBtn.textContent = entry.isPinned ? "Unpin" : "Pin";
      pinBtn.addEventListener("click", () => {
        moderateEntry(entry.id, { isPinned: !entry.isPinned });
      });

      const hideBtn = document.createElement("button");
      hideBtn.type = "button";
      hideBtn.className = "mod-action-btn";
      hideBtn.textContent = entry.isHidden ? "Restore" : "Hide";
      hideBtn.addEventListener("click", () => {
        moderateEntry(entry.id, { isHidden: !entry.isHidden });
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "mod-action-btn mod-action-btn--danger";
      deleteBtn.textContent = "Delete";
      let armed = false;
      let armTimer = null;
      deleteBtn.addEventListener("click", () => {
        if (!armed) {
          armed = true;
          deleteBtn.textContent = "Confirm Delete?";
          deleteBtn.classList.add("mod-action-btn--confirm");
          armTimer = window.setTimeout(() => {
            armed = false;
            deleteBtn.textContent = "Delete";
            deleteBtn.classList.remove("mod-action-btn--confirm");
          }, 4000);
          return;
        }
        if (armTimer) window.clearTimeout(armTimer);
        deleteBtn.disabled = true;
        deleteBtn.textContent = "Deleting…";
        deleteEntry(entry.id);
      });

      modBar.appendChild(pinBtn);
      modBar.appendChild(hideBtn);
      modBar.appendChild(deleteBtn);
      card.appendChild(modBar);
    }

    return card;
  }

  function renderEntries() {
    const listEl = document.getElementById("entries-list");
    const footerEl = document.getElementById("feed-footer");
    const utilityCount = document.getElementById("utility-entry-count");

    if (utilityCount) {
      const count = state.counts.visible;
      utilityCount.textContent = `${count} ${count === 1 ? "ENTRY" : "ENTRIES"}`;
    }

    if (!listEl) return;
    listEl.innerHTML = "";

    if (state.entries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "feed-empty";
      empty.textContent =
        state.mediaFilter === "all"
          ? "No guestbook entries yet. Be the first to leave a note, voice memo, or video!"
          : `No ${state.mediaFilter} entries found yet.`;
      listEl.appendChild(empty);
    } else {
      for (const entry of state.entries) {
        listEl.appendChild(buildEntryCard(entry));
      }
    }

    if (footerEl) {
      footerEl.hidden = !state.hasMore;
    }
  }

  async function loadEntries(reset) {
    if (reset) {
      state.offset = 0;
    }
    const params = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(state.offset),
      media: state.mediaFilter,
    });
    if (state.isModerator) {
      params.set("filter", state.visibilityFilter);
    }

    try {
      const res = await fetch(`/api/comments?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load entries");
      const data = await res.json();

      state.isModerator = Boolean(data.isModerator);
      state.moderatorConfigured = Boolean(data.moderatorConfigured);
      state.total = Number(data.total || 0);
      state.hasMore = Boolean(data.hasMore);
      state.counts = data.counts || { visible: state.total, hidden: 0 };

      if (reset) {
        state.entries = data.entries || [];
      } else {
        state.entries = [...state.entries, ...(data.entries || [])];
      }
      state.offset = state.entries.length;

      updateModeratorUI();
      renderEntries();
    } catch {
      const listEl = document.getElementById("entries-list");
      if (listEl && reset) {
        listEl.innerHTML = "";
        const errEl = document.createElement("div");
        errEl.className = "feed-empty";
        errEl.textContent = "Could not load guestbook entries right now. Please try refreshing.";
        listEl.appendChild(errEl);
      }
    }
  }

  // ---------- Composer Submission ----------

  async function handleFormSubmit(ev) {
    ev.preventDefault();
    const feedback = document.getElementById("form-feedback");
    const submitBtn = document.getElementById("submit-btn");
    const nameInput = document.getElementById("gb-name");
    const bodyInput = document.getElementById("gb-body");
    const hpInput = document.getElementById("gb-website");
    clearFeedback(feedback);

    if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
      showFeedback(feedback, "Stop your active recording first before posting.", "error");
      return;
    }

    const bodyText = bodyInput ? bodyInput.value.trim() : "";
    if (!bodyText && !state.stagedFile) {
      showFeedback(feedback, "Write a message or attach an audio/video clip first.", "error");
      return;
    }

    const formData = new FormData();
    formData.append("authorName", nameInput ? nameInput.value.trim() : "");
    formData.append("body", bodyText);
    formData.append("website", hpInput ? hpInput.value : "");
    if (state.isRolledSillyName) {
      formData.append("isSillyName", "1");
    }
    if (state.stagedFile) {
      formData.append("media", state.stagedFile, state.stagedFile.name);
      if (state.stagedDurationMs) {
        formData.append("mediaDurationMs", String(state.stagedDurationMs));
      }
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = state.stagedFile ? "Uploading & Posting…" : "Posting…";
    }

    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback(feedback, data.error || "Could not post your comment.", "error");
        return;
      }

      const assignedName = data.entry?.authorName || "";
      const wasSilly = Boolean(data.entry?.isSillyName);

      if (bodyInput) bodyInput.value = "";
      const charCounter = document.getElementById("char-counter");
      if (charCounter) charCounter.textContent = "0 / 2000";
      if (state.isRolledSillyName && nameInput) {
        nameInput.value = "";
        state.isRolledSillyName = false;
        const sillyHint = document.getElementById("silly-hint");
        if (sillyHint) sillyHint.hidden = true;
      }

      clearStagedMedia();
      setMediaMode("none");

      showFeedback(
        feedback,
        wasSilly
          ? `Posted as ${assignedName}!`
          : `Posted to the guestbook as ${assignedName}!`,
        "success"
      );

      await loadEntries(true);
    } catch {
      showFeedback(feedback, "Network error while posting. Please try again.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Post to Guestbook";
      }
    }
  }

  // ---------- Wire Events ----------

  function initComposer() {
    const nameInput = document.getElementById("gb-name");
    const sillyHint = document.getElementById("silly-hint");
    const rollBtn = document.getElementById("roll-silly-btn");
    const bodyInput = document.getElementById("gb-body");
    const charCounter = document.getElementById("char-counter");

    nameInput?.addEventListener("input", () => {
      state.isRolledSillyName = false;
      if (sillyHint) sillyHint.hidden = true;
    });

    rollBtn?.addEventListener("click", async () => {
      try {
        const res = await fetch("/api/comments/silly-name");
        const data = await res.json();
        if (data.name && nameInput) {
          nameInput.value = data.name;
          state.isRolledSillyName = true;
          if (sillyHint) sillyHint.hidden = false;
        }
      } catch {
        // ignore
      }
    });

    bodyInput?.addEventListener("input", () => {
      if (charCounter) {
        charCounter.textContent = `${bodyInput.value.length} / 2000`;
      }
    });

    document.querySelectorAll(".media-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const mode = tab.getAttribute("data-mode") || "none";
        setMediaMode(mode);
      });
    });

    document.getElementById("record-audio-btn")?.addEventListener("click", () => {
      toggleRecording("audio");
    });

    document.getElementById("record-video-btn")?.addEventListener("click", () => {
      toggleRecording("video");
    });

    document.getElementById("audio-file-input")?.addEventListener("change", (ev) => {
      const file = ev.target.files?.[0];
      if (file) stageMediaFile(file, "audio", null);
    });

    document.getElementById("video-file-input")?.addEventListener("change", (ev) => {
      const file = ev.target.files?.[0];
      if (file) stageMediaFile(file, "video", null);
    });

    document.getElementById("clear-media-btn")?.addEventListener("click", () => {
      clearStagedMedia();
    });

    document.getElementById("guestbook-form")?.addEventListener("submit", handleFormSubmit);
  }

  function initFeedControls() {
    document.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const nextFilter = chip.getAttribute("data-media-filter") || "all";
        if (nextFilter === state.mediaFilter) return;
        state.mediaFilter = nextFilter;
        document.querySelectorAll(".filter-chip").forEach((c) => {
          c.classList.toggle("is-active", c.getAttribute("data-media-filter") === nextFilter);
        });
        loadEntries(true);
      });
    });

    document.querySelectorAll(".mod-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const nextVis = tab.getAttribute("data-visibility") || "visible";
        if (nextVis === state.visibilityFilter) return;
        state.visibilityFilter = nextVis;
        document.querySelectorAll(".mod-tab").forEach((t) => {
          t.classList.toggle("is-active", t.getAttribute("data-visibility") === nextVis);
        });
        loadEntries(true);
      });
    });

    document.getElementById("load-more-btn")?.addEventListener("click", () => {
      loadEntries(false);
    });

    document.getElementById("mod-trigger-btn")?.addEventListener("click", () => {
      if (state.isModerator) {
        document.getElementById("mod-banner")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else {
        clearFeedback(document.getElementById("mod-feedback"));
        openModal("mod-modal");
        document.getElementById("mod-passphrase")?.focus();
      }
    });

    document.getElementById("mod-login-form")?.addEventListener("submit", handleModLogin);
    document.getElementById("mod-logout-btn")?.addEventListener("click", handleModLogout);
  }

  // ---------- Boot ----------

  document.addEventListener("DOMContentLoaded", async () => {
    initTheme();
    initModals();
    initComposer();
    initFeedControls();
    await loadEntries(true);

    // Optional ?mod shortcut to open moderator sign-in directly
    const params = new URLSearchParams(window.location.search);
    if (params.has("mod") && !state.isModerator) {
      openModal("mod-modal");
      document.getElementById("mod-passphrase")?.focus();
    }
  });
})();
