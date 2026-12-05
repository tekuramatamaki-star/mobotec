#!/usr/bin/env node
/**
 * Generate favicon and app icons from official Mobotech logo-icon.jpg
 * Run: node scripts/generate-icons.js
 */

import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const INPUT_ICON = path.resolve('public/brand/logo-icon.jpg');

const OUTPUT_DIR = path.resolve('src/app');

async function generateIcons() {
  console.log('🔧 Generating favicon and app icons...');
  
  // Ensure output directory exists
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  // 1. Generate icon.png (512x512) - for browser tabs & Google Search
  await sharp(INPUT_ICON)
    .resize(512, 512, {
      fit: 'contain',
      background: { r: 10, g: 10, b: 10, alpha: 1 }, // #0A0A0A background
    })
    .png({ quality: 100, compressionLevel: 6 })
    .toFile(path.join(OUTPUT_DIR, 'icon.png'));
  console.log('✅ Generated src/app/icon.png (512x512)');

  // 2. Generate apple-icon.png (180x180) - for iOS home screen
  await sharp(INPUT_ICON)
    .resize(180, 180, {
      fit: 'contain',
      background: { r: 10, g: 10, b: 10, alpha: 1 },
    })
    .png({ quality: 100, compressionLevel: 6 })
    .toFile(path.join(OUTPUT_DIR, 'apple-icon.png'));
  console.log('✅ Generated src/app/apple-icon.png (180x180)');

  // 3. Generate a smaller version for potential admin use (32x32)
  await sharp(INPUT_ICON)
    .resize(32, 32, {
      fit: 'contain',
      background: { r: 10, g: 10, b: 10, alpha: 1 },
    })
    .png({ quality: 100, compressionLevel: 6 })
    .toFile(path.join(OUTPUT_DIR, 'icon-32.png'));
  console.log('✅ Generated src/app/icon-32.png (32x32)');

  // 4. Generate favicon.ico (256x256, PNG-compressed ICO).
  //    Browsers request /favicon.ico by default on documents without a <head>
  //    icon link (e.g. /sitemap.xml) — a 404 there shows up as a console error
  //    (QA-FINAL finding). ICO container = ICONDIR (6B) + ICONDIRENTRY (16B)
  //    + PNG payload; width/height byte 0 means 256px.
  const faviconPng = await sharp(INPUT_ICON)
    .resize(256, 256, {
      fit: 'contain',
      background: { r: 10, g: 10, b: 10, alpha: 1 },
    })
    // Turbopack's ICO decoder rejects non-RGBA PNGs — force the alpha channel
    // and skip `quality` (it switches sharp to palette mode → colorType 3).
    .ensureAlpha()
    .png({ compressionLevel: 6 })
    .toBuffer();

  const icoHeader = Buffer.alloc(6);
  icoHeader.writeUInt16LE(0, 0); // reserved
  icoHeader.writeUInt16LE(1, 2); // type: icon
  icoHeader.writeUInt16LE(1, 4); // image count

  const icoEntry = Buffer.alloc(16);
  icoEntry.writeUInt8(0, 0); // width  -> 256px
  icoEntry.writeUInt8(0, 1); // height -> 256px
  icoEntry.writeUInt8(0, 2); // palette color count
  icoEntry.writeUInt8(0, 3); // reserved
  icoEntry.writeUInt16LE(1, 4); // color planes
  icoEntry.writeUInt16LE(32, 6); // bits per pixel
  icoEntry.writeUInt32LE(faviconPng.length, 8); // payload size
  icoEntry.writeUInt32LE(22, 12); // payload offset (6 + 16)

  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'favicon.ico'),
    Buffer.concat([icoHeader, icoEntry, faviconPng]),
  );
  console.log('✅ Generated src/app/favicon.ico (256x256)');

  console.log('🎉 All icons generated successfully!');
}

generateIcons().catch((err) => {
  console.error('❌ Error generating icons:', err);
  process.exit(1);
});