import { createExecutionContext, env, SELF, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import worker from "../src/index";
import type { GuestbookEnv } from "../src/services/guestbook";

function envWithSecret(secret = "super-secret-mod-passphrase"): GuestbookEnv {
  return {
    ...env,
    MODERATOR_SECRET: secret,
  };
}

async function callWorker(request: Request, customEnv?: GuestbookEnv): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(request, customEnv ?? envWithSecret(), ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

describe("Remlap Labs Comments & Guestbook", () => {
  it("serves /comments page with camera/microphone Permissions-Policy", async () => {
    const res = await SELF.fetch("https://remlaplabs.com/comments");
    expect(res.status).toBe(200);
    expect(res.headers.get("Permissions-Policy")).toContain("camera=(self)");
    expect(res.headers.get("Permissions-Policy")).toContain("microphone=(self)");
    const html = await res.text();
    expect(html).toContain("Comments &amp; Guestbook");
    expect(html).toContain("Record Audio");
    expect(html).toContain("Record Video");
  });

  it("generates silly names via /api/comments/silly-name and assigns one when authorName is blank", async () => {
    const rollRes = await callWorker(new Request("https://remlaplabs.com/api/comments/silly-name"));
    expect(rollRes.status).toBe(200);
    const rolled = (await rollRes.json()) as { name: string };
    expect(rolled.name.split(" ").length).toBeGreaterThanOrEqual(2);

    // Post with blank name -> server assigns a silly name
    const postRes = await callWorker(
      new Request("https://remlaplabs.com/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorName: "   ", body: "Hello from a mysterious visitor!" }),
      })
    );
    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as {
      entry: { id: string; authorName: string; isSillyName: boolean; body: string; mediaType: string };
    };
    expect(created.entry.isSillyName).toBe(true);
    expect(created.entry.authorName.trim().length).toBeGreaterThan(3);
    expect(created.entry.body).toBe("Hello from a mysterious visitor!");
    expect(created.entry.mediaType).toBe("none");

    // Post with custom name -> preserves name and sets isSillyName = false
    const customRes = await callWorker(
      new Request("https://remlaplabs.com/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorName: "Russell", body: "Testing custom display name" }),
      })
    );
    expect(customRes.status).toBe(201);
    const customCreated = (await customRes.json()) as {
      entry: { authorName: string; isSillyName: boolean };
    };
    expect(customCreated.entry.authorName).toBe("Russell");
    expect(customCreated.entry.isSillyName).toBe(false);
  });

  it("rejects empty submissions, honeypot bots, and unsupported media MIME types", async () => {
    const emptyRes = await callWorker(
      new Request("https://remlaplabs.com/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorName: "Alice", body: "   " }),
      })
    );
    expect(emptyRes.status).toBe(400);

    const botRes = await callWorker(
      new Request("https://remlaplabs.com/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName: "SpamBot",
          body: "Buy crypto",
          website: "https://spam.example",
        }),
      })
    );
    expect(botRes.status).toBe(400);

    const badForm = new FormData();
    badForm.append("body", "Executable upload");
    badForm.append(
      "media",
      new File([new Uint8Array([1, 2, 3, 4])], "evil.exe", { type: "application/octet-stream" })
    );
    const badMimeRes = await callWorker(
      new Request("https://remlaplabs.com/api/comments", {
        method: "POST",
        body: badForm,
      })
    );
    expect(badMimeRes.status).toBe(400);
  });

  it("stores and streams multi-chunk audio/video uploads with HTTP Range support", async () => {
    // 600 KB payload spans 2 chunks (512 KB + 88 KB)
    const size = 600 * 1024;
    const payload = new Uint8Array(size);
    for (let i = 0; i < size; i += 1) {
      payload[i] = i % 251;
    }

    const form = new FormData();
    form.append("authorName", "VideoTester");
    form.append("body", "Check out this clip!");
    form.append("mediaDurationMs", "12500");
    form.append("media", new File([payload], "clip.webm", { type: "video/webm" }));

    const postRes = await callWorker(
      new Request("https://remlaplabs.com/api/comments", {
        method: "POST",
        body: form,
      })
    );
    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as {
      entry: {
        id: string;
        mediaType: string;
        mediaMime: string;
        mediaSize: number;
        mediaDurationMs: number;
        mediaUrl: string;
      };
    };
    expect(created.entry.mediaType).toBe("video");
    expect(created.entry.mediaMime).toBe("video/webm");
    expect(created.entry.mediaSize).toBe(size);
    expect(created.entry.mediaDurationMs).toBe(12500);
    expect(created.entry.mediaUrl).toBe(`/api/comments/media/${created.entry.id}`);

    // Full GET stream
    const fullRes = await callWorker(new Request(`https://remlaplabs.com${created.entry.mediaUrl}`));
    expect(fullRes.status).toBe(200);
    expect(fullRes.headers.get("Content-Type")).toBe("video/webm");
    expect(fullRes.headers.get("Accept-Ranges")).toBe("bytes");
    expect(fullRes.headers.get("Content-Length")).toBe(String(size));
    const fullBytes = new Uint8Array(await fullRes.arrayBuffer());
    expect(fullBytes.byteLength).toBe(size);
    expect(fullBytes[0]).toBe(0);
    expect(fullBytes[512 * 1024]).toBe((512 * 1024) % 251);
    expect(fullBytes[size - 1]).toBe((size - 1) % 251);

    // Cross-chunk HTTP Range request (straddling the 512 KB chunk boundary)
    const rangeStart = 512 * 1024 - 10;
    const rangeEnd = 512 * 1024 + 19;
    const rangeRes = await callWorker(
      new Request(`https://remlaplabs.com${created.entry.mediaUrl}`, {
        headers: { Range: `bytes=${rangeStart}-${rangeEnd}` },
      })
    );
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get("Content-Range")).toBe(`bytes ${rangeStart}-${rangeEnd}/${size}`);
    const rangeBytes = new Uint8Array(await rangeRes.arrayBuffer());
    expect(rangeBytes.byteLength).toBe(30);
    for (let i = 0; i < 30; i += 1) {
      expect(rangeBytes[i]).toBe((rangeStart + i) % 251);
    }
  });

  it("enforces moderator authentication for hide, pin, and permanent delete", async () => {
    // Create an audio entry to moderate
    const form = new FormData();
    form.append("authorName", "TrollUser");
    form.append("body", "Bad stuff to remove");
    form.append(
      "media",
      new File([new Uint8Array([9, 8, 7, 6, 5])], "voice.webm", { type: "audio/webm" })
    );
    const postRes = await callWorker(
      new Request("https://remlaplabs.com/api/comments", { method: "POST", body: form })
    );
    expect(postRes.status).toBe(201);
    const { entry } = (await postRes.json()) as { entry: { id: string; mediaUrl: string } };

    // Unauthenticated DELETE -> 401
    const unauthDel = await callWorker(
      new Request(`https://remlaplabs.com/api/comments/${entry.id}`, { method: "DELETE" })
    );
    expect(unauthDel.status).toBe(401);

    // Wrong passphrase -> 401
    const badLogin = await callWorker(
      new Request("https://remlaplabs.com/api/comments/mod/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase: "wrong-password" }),
      })
    );
    expect(badLogin.status).toBe(401);

    // Valid passphrase -> sets HttpOnly cookie
    const goodLogin = await callWorker(
      new Request("https://remlaplabs.com/api/comments/mod/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase: "super-secret-mod-passphrase" }),
      })
    );
    expect(goodLogin.status).toBe(200);
    const setCookie = goodLogin.headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("remlap_mod=");
    expect(setCookie).toContain("HttpOnly");
    const cookiePair = setCookie.split(";")[0];

    // Hide the entry as moderator
    const hideRes = await callWorker(
      new Request(`https://remlaplabs.com/api/comments/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookiePair },
        body: JSON.stringify({ isHidden: true }),
      })
    );
    expect(hideRes.status).toBe(200);

    // Public media request for hidden entry -> 404
    const publicHiddenMedia = await callWorker(
      new Request(`https://remlaplabs.com${entry.mediaUrl}`)
    );
    expect(publicHiddenMedia.status).toBe(404);

    // Moderator media request for hidden entry -> 200
    const modHiddenMedia = await callWorker(
      new Request(`https://remlaplabs.com${entry.mediaUrl}`, {
        headers: { Cookie: cookiePair },
      })
    );
    expect(modHiddenMedia.status).toBe(200);

    // Permanently delete the entry as moderator
    const delRes = await callWorker(
      new Request(`https://remlaplabs.com/api/comments/${entry.id}`, {
        method: "DELETE",
        headers: { Cookie: cookiePair },
      })
    );
    expect(delRes.status).toBe(200);

    // Media is gone even for moderator
    const afterDelMedia = await callWorker(
      new Request(`https://remlaplabs.com${entry.mediaUrl}`, {
        headers: { Cookie: cookiePair },
      })
    );
    expect(afterDelMedia.status).toBe(404);

    // Logout clears cookie
    const logoutRes = await callWorker(
      new Request("https://remlaplabs.com/api/comments/mod/logout", {
        method: "POST",
        headers: { Cookie: cookiePair },
      })
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});
