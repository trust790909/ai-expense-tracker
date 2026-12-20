// Encode the approved imagegen artwork as web assets. No image generation or API calls.
// node scripts/build-brand-assets.mjs <transparent-mascot.png> <share-card.png>
import { readFile, writeFile, mkdir } from "node:fs/promises";
import sharp from "sharp";

const [mascot, shareCard] = process.argv.slice(2);
if (!mascot || !shareCard) throw new Error("Provide the two approved artwork paths.");
await mkdir("public/brand", { recursive: true });
await sharp(mascot).resize({ width: 320 }).webp({ quality: 88 }).toFile("public/brand/cloud-mascot.webp");
await sharp(shareCard).resize(1200, 630, { fit: "fill" }).png({ palette: true, quality: 95 }).toFile("public/brand/share-blue-v1.png");

const icon = await readFile("app/icon.svg");
await sharp(icon).resize(180, 180).png().toFile("app/apple-icon.png");
const sizes = [16, 32, 48, 64, 256];
const images = await Promise.all(sizes.map((size) => sharp(icon).resize(size, size).png().toBuffer()));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
images.forEach((image, index) => {
  const at = 6 + index * 16;
  header[at] = sizes[index] === 256 ? 0 : sizes[index];
  header[at + 1] = header[at];
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(image.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += image.length;
});
await writeFile("app/favicon.ico", Buffer.concat([header, ...images]));
console.log("Encoded mascot, 1200×630 sharing card, SVG/ICO favicon and Apple icon.");
