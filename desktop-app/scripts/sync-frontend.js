// Copies the real app files — home.html, index.html and guide.html (plus the
// guide's screenshots in guide-images/ and its recorded narration in
// guide-audio/), living at the project root, the same
// files used on the web — into src/ so Tauri bundles the exact same code.
// This keeps the root files as the single source of truth; nothing under
// desktop-app/ should ever be hand-edited directly.
import { existsSync, mkdirSync, copyFileSync, cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const destDir = path.join(here, '..', 'src');

if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true });

for (const file of ['home.html', 'index.html', 'guide.html', 'guia.html', 'guide.css', 'guide-reader.js']) {
  const src = path.join(root, file);
  const dest = path.join(destDir, file);
  if (!existsSync(src)) {
    console.error(`Could not find ${src} — expected it at the project root.`);
    process.exit(1);
  }
  copyFileSync(src, dest);
  console.log(`Synced ${src} -> ${dest}`);
}

for (const folder of ['guide-images', 'guide-images-es', 'guide-audio', 'guia-audio']) {
  const src = path.join(root, folder);
  const dest = path.join(destDir, folder);
  if (!existsSync(src)) {
    console.error(`Could not find ${src} — expected it at the project root.`);
    process.exit(1);
  }
  // Start clean so a screenshot removed at the root doesn't linger in the app.
  rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true });
  console.log(`Synced ${src} -> ${dest}`);
}
