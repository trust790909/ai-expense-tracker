import assert from "node:assert/strict";
import sharp from "sharp";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
for (const [path, type] of [["/brand/share-blue-v1.png", "image/png"], ["/brand/cloud-mascot.webp", "image/webp"], ["/favicon.ico", "image/"], ["/icon.svg", "image/svg+xml"], ["/apple-icon.png", "image/png"]]) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, path);
  assert.ok(response.headers.get("content-type")?.includes(type), path);
}
const image = await sharp("public/brand/share-blue-v1.png").metadata();
assert.equal(image.width, 1200); assert.equal(image.height, 630);
assert.equal((await sharp("public/brand/cloud-mascot.webp").metadata()).hasAlpha, true);
for (const path of ["/", "/login", "/register"]) {
  const response = await fetch(base + path, { headers: { "User-Agent": "facebookexternalhit/1.1;line-poker/1.0" }, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const property of ["og:title", "og:description", "og:image"]) assert.ok(html.includes(`property="${property}"`), `${path}: ${property}`);
  const url = html.match(/property="og:image" content="([^"]+)"/)?.[1];
  assert.equal(new URL(url).pathname, "/brand/share-blue-v1.png");
  assert.ok(html.includes("/icon.svg?")); assert.ok(html.includes("/apple-icon.png?"));
}
console.log("PASS: Share PNG is 1200×630; mascot keeps transparency; icons/images are public; unauthenticated LINE crawler receives sharing metadata.");
