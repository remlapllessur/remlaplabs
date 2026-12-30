import { createExecutionContext, SELF, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import {
  fetchGalleryAlbum,
  parseGooglePhotosAlbumHtml,
  validateGalleryAlbumUrl,
} from "../src/services/gallery";

const SAMPLE_ALBUM_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta property="og:title" content="FAV.WP · Oct 28, 2017 – Oct 9, 2026 📸">
</head>
<body>
<script>
AF_initDataCallback({key: 'ds:1', hash: '2', data:[null, [
  ["photo-square", ["https://lh3.googleusercontent.com/pw/AP1GczSquareExample12345678901234567890", 3024, 3024], 1509220930000, "x", -18000000],
  ["photo-landscape", ["https://lh3.googleusercontent.com/pw/AP1GczLandscapeExample1234567890123456", 4032, 3024], 1791570632860, "y", -18000000],
  ["photo-portrait", ["https://lh3.googleusercontent.com/pw/AP1GczPortraitExample12345678901234567", 2160, 3240], 1700000000000, "z", -18000000],
  ["photo-duplicate", ["https://lh3.googleusercontent.com/pw/AP1GczLandscapeExample1234567890123456=s321-no", 4032, 3024], 1791570632860, "y2", -18000000]
], null, ["AF1QipAlbumId12345678", "FAV.WP", [1509220930000, 1791570632860], null, ["https://lh3.googleusercontent.com/pw/AP1GczCoverExample12345678901234567890", 2160, 3240]]], sideChannel: {}});
</script>
</body>
</html>`;

describe("Photo Gallery service & routes", () => {
  it("validates allowed Google Photos album URLs", () => {
    expect(validateGalleryAlbumUrl("https://photos.app.goo.gl/qpfK1ZZNxJ2mafKB8")).toBe(
      "https://photos.app.goo.gl/qpfK1ZZNxJ2mafKB8"
    );
    expect(
      validateGalleryAlbumUrl("https://photos.google.com/share/AF1QipTest?key=abc")
    ).toBe("https://photos.google.com/share/AF1QipTest?key=abc");
    expect(validateGalleryAlbumUrl("http://photos.app.goo.gl/qpfK1ZZNxJ2mafKB8")).toBeNull();
    expect(validateGalleryAlbumUrl("https://example.com/album")).toBeNull();
    expect(validateGalleryAlbumUrl("not-a-url")).toBeNull();
  });

  it("parses Google Photos AF_initDataCallback HTML with counts, years, and deduplication", () => {
    const parsed = parseGooglePhotosAlbumHtml(
      SAMPLE_ALBUM_HTML,
      "https://photos.app.goo.gl/qpfK1ZZNxJ2mafKB8",
      "https://photos.google.com/share/AF1QipAlbumId12345678",
      1800000000000
    );

    expect(parsed.albumId).toBe("AF1QipAlbumId12345678");
    expect(parsed.title).toBe("FAV.WP");
    expect(parsed.coverUrl).toContain("AP1GczCoverExample12345678901234567890=w1600-no");
    expect(parsed.counts).toEqual({
      total: 3,
      landscape: 1,
      portrait: 1,
      square: 1,
    });
    expect(parsed.years).toEqual([2026, 2023, 2017]);
    // Sorted newest first
    expect(parsed.photos[0].id).toBe("photo-landscape");
    expect(parsed.photos[0].orientation).toBe("landscape");
    expect(parsed.photos[0].thumbUrl).toMatch(/=w720-no$/);
    expect(parsed.photos[0].fullUrl).toMatch(/=w2400-no$/);
    expect(parsed.photos[0].downloadUrl).toMatch(/=d$/);
    expect(parsed.photos[1].orientation).toBe("portrait");
    expect(parsed.photos[2].orientation).toBe("square");
  });

  it("falls back to regex extraction when AF_initDataCallback is absent", () => {
    const fallbackHtml = `<html><head><meta property="og:title" content="Road Trip · 2026 📸"></head><body>
      <img src="https://lh3.googleusercontent.com/pw/AP1GczFallbackPhotoOne12345678901234567890=w600-no">
      <img src="https://lh3.googleusercontent.com/pw/AP1GczFallbackPhotoTwo12345678901234567890=w600-no">
    </body></html>`;

    const parsed = parseGooglePhotosAlbumHtml(
      fallbackHtml,
      "https://photos.app.goo.gl/test",
      "https://photos.google.com/share/test"
    );

    expect(parsed.title).toBe("Road Trip");
    expect(parsed.counts.total).toBe(2);
    expect(parsed.photos[0].thumbUrl).toContain("AP1GczFallbackPhotoOne");
  });

  it("caches album responses at the edge and supports bypassCache refresh", async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls++;
      return new Response(SAMPLE_ALBUM_HTML, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    };

    const albumUrl = "https://photos.app.goo.gl/cacheTestAlbum123";

    const ctx1 = createExecutionContext();
    const first = await fetchGalleryAlbum(albumUrl, ctx1, mockFetch, false);
    await waitOnExecutionContext(ctx1);
    expect(calls).toBe(1);
    expect(first.cached).toBe(false);
    expect(first.counts.total).toBe(3);

    const ctx2 = createExecutionContext();
    const second = await fetchGalleryAlbum(albumUrl, ctx2, mockFetch, false);
    await waitOnExecutionContext(ctx2);
    expect(calls).toBe(1);
    expect(second.cached).toBe(true);
    expect(second.counts.total).toBe(3);

    const ctx3 = createExecutionContext();
    const refreshed = await fetchGalleryAlbum(albumUrl, ctx3, mockFetch, true);
    await waitOnExecutionContext(ctx3);
    expect(calls).toBe(2);
    expect(refreshed.cached).toBe(false);
  });

  it("serves /gallery HTML with security headers and rejects POST /api/gallery", async () => {
    const pageRes = await SELF.fetch("https://remlaplabs.com/gallery");
    expect(pageRes.status).toBe(200);
    expect(pageRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(pageRes.headers.get("X-Frame-Options")).toBe("DENY");
    const html = await pageRes.text();
    expect(html).toContain("Photo Gallery — Remlap Labs");
    expect(html).toContain("/gallery.js");

    const badMethod = await SELF.fetch("https://remlaplabs.com/api/gallery", {
      method: "POST",
    });
    expect(badMethod.status).toBe(405);
  });
});
