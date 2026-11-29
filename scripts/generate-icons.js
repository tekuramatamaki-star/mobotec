#!/usr/bin/env node
/**
 * Generate favicon and app icons from official Mobotech logo-icon.jpg
 * Run: node scripts/generate-icons.js
 */

import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const INPUT_ICON = path.resolve('public/brand/logo-icon.jpg');
const INPUT_FULL = path.resolve('public/brand/logo-full.jpg');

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

  console.log('🎉 All icons generated successfully!');
}

generateIcons().catch((err) => {
  console.error('❌ Error generating icons:', err);
  process.exit(1);
});