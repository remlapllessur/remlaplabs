export type GuestbookEnv = Env & {
  MODERATOR_SECRET?: string;
};

export type GuestbookMediaType = "none" | "audio" | "video";

export interface GuestbookEntry {
  id: string;
  authorName: string;
  isSillyName: boolean;
  body: string;
  mediaType: GuestbookMediaType;
  mediaMime: string | null;
  mediaSize: number;
  mediaDurationMs: number | null;
  mediaUrl: string | null;
  authorCity: string | null;
  isPinned: boolean;
  isHidden: boolean;
  createdAt: string;
}

interface GuestbookEntryRow {
  id: string;
  author_name: string;
  is_silly_name: number;
  body: string;
  media_type: GuestbookMediaType;
  media_mime: string | null;
  media_size: number;
  media_duration_ms: number | null;
  media_chunk_count: number;
  author_city: string | null;
  is_pinned: number;
  is_hidden: number;
  created_at: string;
}

const CHUNK_SIZE_BYTES = 512 * 1024; // 512 KB per D1 BLOB row (well under 2 MB D1 row limit)
const MAX_AUTHOR_NAME_LENGTH = 60;
const MAX_BODY_LENGTH = 2000;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_VIDEO_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_REQUEST_BYTES = 16 * 1024 * 1024; // 16 MB guard for multipart overhead

const MOD_COOKIE_NAME = "remlap_mod";
const MOD_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const ALLOWED_AUDIO_MIMES = new Set<string>([
  "audio/webm",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/aac",
  "audio/flac",
]);

const ALLOWED_VIDEO_MIMES = new Set<string>([
  "video/webm",
  "video/mp4",
  "video/quicktime",
  "video/ogg",
]);

const SILLY_PREFIXES = [
  "Captain",
  "Professor",
  "Disco",
  "Admiral",
  "Turbo",
  "Baroness",
  "Cosmic",
  "Sir",
  "Wobbly",
  "Sneaky",
  "Electric",
  "Bouncy",
  "Funky",
  "Doctor",
  "DJ",
  "Velvet",
  "Sparkle",
  "Captain",
  "Mighty",
  "Snazzy",
  "Giggling",
  "Astro",
  "Noodle",
  "Zesty",
  "Crunchy",
  "Whimsical",
  "Dapper",
  "Jolly",
  "Quantum",
  "Sassy",
  "Fuzzy",
  "Galactic",
  "Hyper",
  "Pudding",
  "Sunny",
  "Lucky",
] as const;

const SILLY_NOUNS = [
  "Wafflecone",
  "Sasquatch",
  "Pickles",
  "Marmot",
  "Moonbeam",
  "Pancakes",
  "Kazoo",
  "Penguin",
  "Dumpling",
  "Otter",
  "Walrus",
  "Turnip",
  "Pretzel",
  "Platypus",
  "Burrito",
  "Moose",
  "Avocado",
  "Biscuit",
  "Capybara",
  "Taco",
  "Narwhal",
  "Nugget",
  "Flamingo",
  "Toaster",
  "Hamster",
  "Bagel",
  "Llama",
  "Spaghetti",
  "Muffin",
  "Badger",
  "Banjo",
  "Gopher",
  "Popsicle",
  "Raccoon",
  "Croissant",
  "Hedgehog",
  "Meatball",
  "Chinchilla",
  "Cupcake",
  "Yeti",
] as const;

export function generateSillyName(): string {
  const randomValues = new Uint32Array(2);
  crypto.getRandomValues(randomValues);
  const prefix = SILLY_PREFIXES[randomValues[0] % SILLY_PREFIXES.length];
  const noun = SILLY_NOUNS[randomValues[1] % SILLY_NOUNS.length];
  return `${prefix} ${noun}`;
}

export function isModeratorConfigured(env: GuestbookEnv): boolean {
  return typeof env.MODERATOR_SECRET === "string" && env.MODERATOR_SECRET.trim().length > 0;
}

function getModeratorSecret(env: GuestbookEnv): string | null {
  if (!isModeratorConfigured(env)) return null;
  return env.MODERATOR_SECRET!.trim();
}

async function timingSafeStringEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(hashA, hashB);
}

async function signModeratorExpiry(expiresAtMs: number, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`remlap-mod:${expiresAtMs}`)
  );
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (key) {
      result[key] = value;
    }
  }
  return result;
}

export async function verifyModeratorPassphrase(
  passphrase: string,
  env: GuestbookEnv
): Promise<boolean> {
  const secret = getModeratorSecret(env);
  if (!secret || !passphrase) return false;
  return timingSafeStringEqual(passphrase.trim(), secret);
}

export async function createModeratorSessionCookie(
  requestUrl: URL,
  env: GuestbookEnv
): Promise<string> {
  const secret = getModeratorSecret(env);
  if (!secret) {
    throw new Error("MODERATOR_SECRET is not configured");
  }
  const expiresAtMs = Date.now() + MOD_SESSION_TTL_SECONDS * 1000;
  const signature = await signModeratorExpiry(expiresAtMs, secret);
  const secureFlag = requestUrl.protocol === "https:" ? "; Secure" : "";
  return `${MOD_COOKIE_NAME}=${expiresAtMs}.${signature}; HttpOnly; SameSite=Strict; Path=/api/comments; Max-Age=${MOD_SESSION_TTL_SECONDS}${secureFlag}`;
}

export function clearModeratorSessionCookie(requestUrl: URL): string {
  const secureFlag = requestUrl.protocol === "https:" ? "; Secure" : "";
  return `${MOD_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/api/comments; Max-Age=0${secureFlag}`;
}

export async function verifyModeratorRequest(
  request: Request,
  env: GuestbookEnv
): Promise<boolean> {
  const secret = getModeratorSecret(env);
  if (!secret) return false;

  // 1. Check Authorization: Bearer <secret> or X-Moderator-Secret header
  const authHeader = request.headers.get("Authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && (await timingSafeStringEqual(token, secret))) {
      return true;
    }
  }
  const modHeader = request.headers.get("X-Moderator-Secret");
  if (modHeader && (await timingSafeStringEqual(modHeader.trim(), secret))) {
    return true;
  }

  // 2. Check signed HttpOnly cookie
  const cookies = parseCookies(request.headers.get("Cookie"));
  const rawCookie = cookies[MOD_COOKIE_NAME];
  if (!rawCookie) return false;

  const dotIndex = rawCookie.indexOf(".");
  if (dotIndex <= 0) return false;
  const expiresStr = rawCookie.slice(0, dotIndex);
  const providedSig = rawCookie.slice(dotIndex + 1);
  const expiresAtMs = Number(expiresStr);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    return false;
  }
  if (!/^[0-9a-f]{64}$/i.test(providedSig)) {
    return false;
  }

  const expectedSig = await signModeratorExpiry(expiresAtMs, secret);
  return timingSafeStringEqual(providedSig.toLowerCase(), expectedSig);
}

async function ensureGuestbookSchema(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS guestbook_entries (
        id TEXT PRIMARY KEY,
        author_name TEXT NOT NULL,
        is_silly_name INTEGER NOT NULL DEFAULT 0,
        body TEXT NOT NULL DEFAULT '',
        media_type TEXT NOT NULL DEFAULT 'none' CHECK (media_type IN ('none', 'audio', 'video')),
        media_mime TEXT,
        media_size INTEGER NOT NULL DEFAULT 0,
        media_duration_ms INTEGER,
        media_chunk_count INTEGER NOT NULL DEFAULT 0,
        author_city TEXT,
        is_pinned INTEGER NOT NULL DEFAULT 0,
        is_hidden INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS guestbook_media_chunks (
        entry_id TEXT NOT NULL,
        chunk_index INTEGER NOT NULL,
        data BLOB NOT NULL,
        PRIMARY KEY (entry_id, chunk_index),
        FOREIGN KEY (entry_id) REFERENCES guestbook_entries(id) ON DELETE CASCADE
      )
    `),
    db.prepare(`
      CREATE INDEX IF NOT EXISTS idx_guestbook_entries_feed
        ON guestbook_entries (is_hidden, is_pinned DESC, created_at DESC)
    `),
  ]);
}

function isMissingTableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /no such table/i.test(message);
}

async function withSchema<T>(db: D1Database, operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isMissingTableError(error)) {
      await ensureGuestbookSchema(db);
      return operation();
    }
    throw error;
  }
}

function mapEntryRow(row: GuestbookEntryRow): GuestbookEntry {
  return {
    id: row.id,
    authorName: row.author_name,
    isSillyName: row.is_silly_name === 1,
    body: row.body,
    mediaType: row.media_type,
    mediaMime: row.media_mime,
    mediaSize: row.media_size,
    mediaDurationMs: row.media_duration_ms,
    mediaUrl: row.media_type !== "none" ? `/api/comments/media/${row.id}` : null,
    authorCity: row.author_city,
    isPinned: row.is_pinned === 1,
    isHidden: row.is_hidden === 1,
    createdAt: row.created_at,
  };
}

function normalizeMimeType(rawMime: string): string {
  const base = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (base === "audio/mp3") return "audio/mpeg";
  if (base === "audio/m4a" || base === "audio/x-m4a") return "audio/mp4";
  if (base === "audio/x-wav") return "audio/wav";
  return base;
}

function detectMediaKind(rawMime: string): { kind: "audio" | "video"; mime: string; maxBytes: number } | null {
  const rawBase = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (ALLOWED_AUDIO_MIMES.has(rawBase)) {
    return { kind: "audio", mime: normalizeMimeType(rawBase), maxBytes: MAX_AUDIO_BYTES };
  }
  if (ALLOWED_VIDEO_MIMES.has(rawBase)) {
    return { kind: "video", mime: normalizeMimeType(rawBase), maxBytes: MAX_VIDEO_BYTES };
  }
  return null;
}

function sanitizeText(raw: string, maxLength: number): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, maxLength);
}

function extractFriendlyCity(request: Request): string | null {
  const cf = request.cf as
    | { city?: string; regionCode?: string; country?: string }
    | undefined;
  if (!cf || typeof cf.city !== "string" || !cf.city.trim()) {
    return null;
  }
  const city = cf.city.trim().slice(0, 40);
  const region = typeof cf.regionCode === "string" ? cf.regionCode.trim().slice(0, 12) : "";
  const country = typeof cf.country === "string" ? cf.country.trim().slice(0, 8) : "";
  if (country === "US" && region) {
    return `${city}, ${region}`;
  }
  if (country) {
    return `${city}, ${country}`;
  }
  return city;
}

function toUint8Array(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (Array.isArray(value)) {
    return new Uint8Array(value as number[]);
  }
  return new Uint8Array(0);
}

export interface ListCommentsOptions {
  limit: number;
  offset: number;
  mediaFilter: "all" | "text" | "audio" | "video";
  visibilityFilter: "visible" | "hidden" | "all";
  isModerator: boolean;
  moderatorConfigured: boolean;
}

export async function listGuestbookEntries(
  db: D1Database,
  options: ListCommentsOptions
): Promise<{
  entries: GuestbookEntry[];
  total: number;
  hasMore: boolean;
  isModerator: boolean;
  moderatorConfigured: boolean;
  counts: { visible: number; hidden: number };
}> {
  const limit = Math.min(Math.max(1, Math.floor(options.limit)), 50);
  const offset = Math.max(0, Math.floor(options.offset));
  const effectiveVisibility = options.isModerator ? options.visibilityFilter : "visible";

  return withSchema(db, async () => {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (effectiveVisibility === "visible") {
      conditions.push("is_hidden = 0");
    } else if (effectiveVisibility === "hidden") {
      conditions.push("is_hidden = 1");
    }

    if (options.mediaFilter === "text") {
      conditions.push("media_type = 'none'");
    } else if (options.mediaFilter === "audio") {
      conditions.push("media_type = 'audio'");
    } else if (options.mediaFilter === "video") {
      conditions.push("media_type = 'video'");
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const rowsQuery = db
      .prepare(
        `SELECT id, author_name, is_silly_name, body, media_type, media_mime, media_size,
                media_duration_ms, media_chunk_count, author_city, is_pinned, is_hidden, created_at
         FROM guestbook_entries
         ${whereClause}
         ORDER BY is_pinned DESC, created_at DESC
         LIMIT ? OFFSET ?`
      )
      .bind(...params, limit, offset);

    const totalQuery = db
      .prepare(`SELECT COUNT(*) AS count FROM guestbook_entries ${whereClause}`)
      .bind(...params);

    const countsQuery = db.prepare(
      `SELECT
         SUM(CASE WHEN is_hidden = 0 THEN 1 ELSE 0 END) AS visible_count,
         SUM(CASE WHEN is_hidden = 1 THEN 1 ELSE 0 END) AS hidden_count
       FROM guestbook_entries`
    );

    const [rowsResult, totalResult, countsResult] = await db.batch([
      rowsQuery,
      totalQuery,
      countsQuery,
    ]);

    const rows = (rowsResult.results ?? []) as unknown as GuestbookEntryRow[];
    const totalRow = (totalResult.results?.[0] ?? { count: 0 }) as { count: number };
    const countsRow = (countsResult.results?.[0] ?? {
      visible_count: 0,
      hidden_count: 0,
    }) as { visible_count: number | null; hidden_count: number | null };

    const total = Number(totalRow.count ?? 0);
    const entries = rows.map(mapEntryRow);

    return {
      entries,
      total,
      hasMore: offset + entries.length < total,
      isModerator: options.isModerator,
      moderatorConfigured: options.moderatorConfigured,
      counts: {
        visible: Number(countsRow.visible_count ?? 0),
        hidden: options.isModerator ? Number(countsRow.hidden_count ?? 0) : 0,
      },
    };
  });
}

export interface CreateEntryError {
  ok: false;
  status: number;
  error: string;
}

export interface CreateEntrySuccess {
  ok: true;
  entry: GuestbookEntry;
}

export async function createGuestbookEntry(
  request: Request,
  db: D1Database
): Promise<CreateEntrySuccess | CreateEntryError> {
  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
      return {
        ok: false,
        status: 413,
        error: "Upload is too large. Max 8 MB for audio and 15 MB for video.",
      };
    }
  }

  const contentType = (request.headers.get("Content-Type") ?? "").toLowerCase();
  let rawAuthorName = "";
  let rawBody = "";
  let rawHoneypot = "";
  let clientSillyFlag = false;
  let mediaDurationMs: number | null = null;
  let mediaFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return { ok: false, status: 400, error: "Invalid multipart form data." };
    }

    const nameField = formData.get("authorName");
    if (typeof nameField === "string") rawAuthorName = nameField;

    const bodyField = formData.get("body");
    if (typeof bodyField === "string") rawBody = bodyField;

    const honeypotField = formData.get("website");
    if (typeof honeypotField === "string") rawHoneypot = honeypotField;

    const sillyField = formData.get("isSillyName");
    if (typeof sillyField === "string") {
      clientSillyFlag = sillyField === "1" || sillyField === "true";
    }

    const durationField = formData.get("mediaDurationMs");
    if (typeof durationField === "string" && durationField.trim() !== "") {
      const parsed = Number(durationField);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 3_600_000) {
        mediaDurationMs = Math.round(parsed);
      }
    }

    const fileField = formData.get("media");
    if (fileField instanceof File && fileField.size > 0) {
      mediaFile = fileField;
    }
  } else if (contentType.includes("application/json")) {
    let parsed: Record<string, unknown>;
    try {
      parsed = (await request.json()) as Record<string, unknown>;
    } catch {
      return { ok: false, status: 400, error: "Invalid JSON payload." };
    }
    if (typeof parsed.authorName === "string") rawAuthorName = parsed.authorName;
    if (typeof parsed.body === "string") rawBody = parsed.body;
    if (typeof parsed.website === "string") rawHoneypot = parsed.website;
    if (typeof parsed.isSillyName === "boolean") clientSillyFlag = parsed.isSillyName;
  } else {
    return {
      ok: false,
      status: 415,
      error: "Unsupported Content-Type. Use multipart/form-data or application/json.",
    };
  }

  // Bot honeypot check
  if (rawHoneypot.trim().length > 0) {
    return { ok: false, status: 400, error: "Invalid submission." };
  }

  const body = sanitizeText(rawBody, MAX_BODY_LENGTH);
  const cleanedName = sanitizeText(rawAuthorName, MAX_AUTHOR_NAME_LENGTH);
  const isSillyName = cleanedName.length === 0 || clientSillyFlag;
  const authorName = cleanedName.length > 0 ? cleanedName : generateSillyName();

  let mediaType: GuestbookMediaType = "none";
  let mediaMime: string | null = null;
  let mediaSize = 0;
  let mediaChunkCount = 0;

  if (mediaFile) {
    const detected = detectMediaKind(mediaFile.type);
    if (!detected) {
      return {
        ok: false,
        status: 400,
        error:
          "Unsupported media format. Please upload or record WebM, MP4, MOV, OGG, MP3, WAV, M4A, or AAC.",
      };
    }
    if (mediaFile.size > detected.maxBytes) {
      const limitMb = Math.round(detected.maxBytes / (1024 * 1024));
      return {
        ok: false,
        status: 413,
        error: `${detected.kind === "video" ? "Video" : "Audio"} exceeds the ${limitMb} MB limit.`,
      };
    }
    mediaType = detected.kind;
    mediaMime = detected.mime;
    mediaSize = mediaFile.size;
    mediaChunkCount = Math.ceil(mediaSize / CHUNK_SIZE_BYTES);
  }

  if (!body && mediaType === "none") {
    return {
      ok: false,
      status: 400,
      error: "Please write a message or attach an audio/video clip.",
    };
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const authorCity = extractFriendlyCity(request);

  await withSchema(db, async () => {
    await db
      .prepare(
        `INSERT INTO guestbook_entries (
          id, author_name, is_silly_name, body, media_type, media_mime, media_size,
          media_duration_ms, media_chunk_count, author_city, is_pinned, is_hidden, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`
      )
      .bind(
        id,
        authorName,
        isSillyName ? 1 : 0,
        body,
        mediaType,
        mediaMime,
        mediaSize,
        mediaDurationMs,
        mediaChunkCount,
        authorCity,
        createdAt
      )
      .run();

    if (mediaFile && mediaChunkCount > 0) {
      try {
        for (let chunkIndex = 0; chunkIndex < mediaChunkCount; chunkIndex += 1) {
          const start = chunkIndex * CHUNK_SIZE_BYTES;
          const end = Math.min(start + CHUNK_SIZE_BYTES, mediaSize);
          const sliceBuffer = await mediaFile.slice(start, end).arrayBuffer();
          await db
            .prepare(
              `INSERT INTO guestbook_media_chunks (entry_id, chunk_index, data)
               VALUES (?, ?, ?)`
            )
            .bind(id, chunkIndex, new Uint8Array(sliceBuffer))
            .run();
        }
      } catch (chunkError) {
        // Clean up partial entry on chunk write failure
        await db.batch([
          db.prepare("DELETE FROM guestbook_media_chunks WHERE entry_id = ?").bind(id),
          db.prepare("DELETE FROM guestbook_entries WHERE id = ?").bind(id),
        ]);
        throw chunkError;
      }
    }
  });

  return {
    ok: true,
    entry: {
      id,
      authorName,
      isSillyName,
      body,
      mediaType,
      mediaMime,
      mediaSize,
      mediaDurationMs,
      mediaUrl: mediaType !== "none" ? `/api/comments/media/${id}` : null,
      authorCity,
      isPinned: false,
      isHidden: false,
      createdAt,
    },
  };
}

function parseByteRange(
  rangeHeader: string | null,
  totalSize: number
): { start: number; end: number; isPartial: boolean } | "invalid" {
  if (!rangeHeader) {
    return { start: 0, end: totalSize - 1, isPartial: false };
  }
  const match = rangeHeader.trim().match(/^bytes=(\d*)-(\d*)$/i);
  if (!match) return "invalid";

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return "invalid";

  let start: number;
  let end: number;

  if (!rawStart) {
    // Suffix range: bytes=-500
    const suffixLength = Number(rawEnd);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return "invalid";
    start = Math.max(0, totalSize - suffixLength);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : totalSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end)) return "invalid";
  }

  if (start < 0 || start >= totalSize || end < start) {
    return "invalid";
  }
  end = Math.min(end, totalSize - 1);
  return { start, end, isPartial: true };
}

export async function serveGuestbookMedia(
  request: Request,
  db: D1Database,
  entryId: string,
  isModerator: boolean,
  securityHeaders: Record<string, string>
): Promise<Response> {
  const row = await withSchema(db, async () => {
    return db
      .prepare(
        `SELECT id, media_type, media_mime, media_size, media_chunk_count, is_hidden
         FROM guestbook_entries
         WHERE id = ?`
      )
      .bind(entryId)
      .first<{
        id: string;
        media_type: GuestbookMediaType;
        media_mime: string | null;
        media_size: number;
        media_chunk_count: number;
        is_hidden: number;
      }>();
  });

  if (
    !row ||
    row.media_type === "none" ||
    !row.media_mime ||
    row.media_size <= 0 ||
    (row.is_hidden === 1 && !isModerator)
  ) {
    return new Response(JSON.stringify({ error: "Media not found" }), {
      status: 404,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...securityHeaders,
      },
    });
  }

  const parsedRange = parseByteRange(request.headers.get("Range"), row.media_size);
  if (parsedRange === "invalid") {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${row.media_size}`,
        ...securityHeaders,
      },
    });
  }

  const { start, end, isPartial } = parsedRange;
  const contentLength = end - start + 1;
  const headers: Record<string, string> = {
    ...securityHeaders,
    "Content-Type": row.media_mime,
    "Content-Length": String(contentLength),
    "Accept-Ranges": "bytes",
    "Cache-Control": row.is_hidden === 1 ? "no-store" : "public, max-age=3600",
    ETag: `"gb-${row.id}"`,
  };
  if (isPartial) {
    headers["Content-Range"] = `bytes ${start}-${end}/${row.media_size}`;
  }

  if (request.method === "HEAD") {
    return new Response(null, {
      status: isPartial ? 206 : 200,
      headers,
    });
  }

  const firstChunk = Math.floor(start / CHUNK_SIZE_BYTES);
  const lastChunk = Math.floor(end / CHUNK_SIZE_BYTES);

  // Stream chunk rows from D1 instead of buffering the entire media file in Worker memory
  let currentChunk = firstChunk;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (currentChunk > lastChunk) {
        controller.close();
        return;
      }

      const chunkIndex = currentChunk;
      currentChunk += 1;

      const chunkRow = await db
        .prepare(
          `SELECT data FROM guestbook_media_chunks
           WHERE entry_id = ? AND chunk_index = ?`
        )
        .bind(entryId, chunkIndex)
        .first<{ data: unknown }>();

      if (!chunkRow) {
        controller.error(new Error(`Missing media chunk ${chunkIndex}`));
        return;
      }

      const bytes = toUint8Array(chunkRow.data);
      const chunkStartByte = chunkIndex * CHUNK_SIZE_BYTES;
      const sliceStart = Math.max(0, start - chunkStartByte);
      const sliceEnd = Math.min(bytes.byteLength, end - chunkStartByte + 1);

      if (sliceEnd > sliceStart) {
        controller.enqueue(bytes.subarray(sliceStart, sliceEnd));
      }
    },
  });

  return new Response(stream, {
    status: isPartial ? 206 : 200,
    headers,
  });
}

export async function moderateGuestbookEntry(
  db: D1Database,
  entryId: string,
  patch: { isHidden?: boolean; isPinned?: boolean }
): Promise<GuestbookEntry | null> {
  return withSchema(db, async () => {
    const existing = await db
      .prepare(
        `SELECT id, author_name, is_silly_name, body, media_type, media_mime, media_size,
                media_duration_ms, media_chunk_count, author_city, is_pinned, is_hidden, created_at
         FROM guestbook_entries
         WHERE id = ?`
      )
      .bind(entryId)
      .first<GuestbookEntryRow>();

    if (!existing) return null;

    const nextHidden =
      typeof patch.isHidden === "boolean" ? (patch.isHidden ? 1 : 0) : existing.is_hidden;
    const nextPinned =
      typeof patch.isPinned === "boolean" ? (patch.isPinned ? 1 : 0) : existing.is_pinned;

    await db
      .prepare(
        `UPDATE guestbook_entries
         SET is_hidden = ?, is_pinned = ?
         WHERE id = ?`
      )
      .bind(nextHidden, nextPinned, entryId)
      .run();

    return mapEntryRow({
      ...existing,
      is_hidden: nextHidden,
      is_pinned: nextPinned,
    });
  });
}

export async function deleteGuestbookEntry(db: D1Database, entryId: string): Promise<boolean> {
  return withSchema(db, async () => {
    const existing = await db
      .prepare("SELECT id FROM guestbook_entries WHERE id = ?")
      .bind(entryId)
      .first<{ id: string }>();

    if (!existing) return false;

    await db.batch([
      db.prepare("DELETE FROM guestbook_media_chunks WHERE entry_id = ?").bind(entryId),
      db.prepare("DELETE FROM guestbook_entries WHERE id = ?").bind(entryId),
    ]);
    return true;
  });
}
