#!/usr/bin/env node
/**
 * After `expo export -p web`: make dist/ ready for GitHub Pages.
 *
 *   1. 404.html = index.html, so a deep link (/coup-game/join/ABCD) boots
 *      the app instead of Pages' 404 page; the router then reads the path.
 *   2. sw.js — a service worker that precaches the app, so it installs to
 *      the home screen and offline games against bots work with no signal.
 *
 * Google font files the app never loads are left out of the precache.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const BASE = '/coup-game/';

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/index.html not found: run `expo export -p web` first');
  process.exit(1);
}

fs.copyFileSync(path.join(DIST, 'index.html'), path.join(DIST, '404.html'));
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

// Fonts the root layout actually loads, e.g. Cairo_700Bold.
const layout = fs.readFileSync(path.join(ROOT, 'app', '_layout.tsx'), 'utf8');
const usedFonts = new Set(layout.match(/\b(?:Cairo|Poppins)_\w+/g) || []);
const isUnusedGoogleFont = (rel) => {
  if (!rel.includes('@expo-google-fonts/')) return false;
  const name = path.basename(rel).split('.')[0];
  return !usedFonts.has(name);
};

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });

const SKIP = new Set(['404.html', 'sw.js', 'metadata.json', '.nojekyll', 'icons/icon-512.png', 'icons/maskable-512.png']);
const files = walk(DIST)
  .map((p) => path.relative(DIST, p).split(path.sep).join('/'))
  .filter((rel) => !SKIP.has(rel) && !isUnusedGoogleFont(rel))
  .sort();

const hash = crypto.createHash('sha256');
for (const rel of files) hash.update(rel).update(fs.readFileSync(path.join(DIST, rel)));
const version = hash.digest('hex').slice(0, 12);

const urls = files.map((rel) => (rel === 'index.html' ? BASE : BASE + rel));
const template = fs.readFileSync(path.join(__dirname, 'sw.template.js'), 'utf8');
fs.writeFileSync(
  path.join(DIST, 'sw.js'),
  template
    .replace("'__VERSION__'", JSON.stringify(version))
    .replace("'__BASE__'", JSON.stringify(BASE))
    .replace("'__PRECACHE__'", JSON.stringify(urls, null, 2)),
);

const bytes = files.reduce((n, rel) => n + fs.statSync(path.join(DIST, rel)).size, 0);
console.log(`web-postbuild: 404.html, sw.js v${version} (${urls.length} files, ${(bytes / 1048576).toFixed(1)} MB precached)`);
