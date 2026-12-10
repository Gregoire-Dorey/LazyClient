import fs from 'fs';
import path from 'path';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const BRANDING_DIR = path.join(DATA_DIR, 'branding');
const ICONS_DIR = path.join(BRANDING_DIR, 'icons');

/** Sources possibles (selon le cwd: racine du monorepo ou server/) */
const ASSET_ROOT_CANDIDATES = [
  path.resolve(process.cwd(), 'client', 'assets'),
  path.resolve(process.cwd(), '..', 'client', 'assets'),
  path.resolve(__dirname, '..', '..', 'client', 'assets'),
];

const PLACEHOLDER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const BACKGROUND_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function writeIfMissing(filePath: string, data: Buffer): void {
  if (!fs.existsSync(filePath)) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, data);
  }
}

function findAssetsRoot(): string | null {
  for (const candidate of ASSET_ROOT_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** Copie source → dest si source existe et est plus récente (ou dest absente). */
function syncFile(source: string, dest: string): boolean {
  if (!fs.existsSync(source)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });

  if (!fs.existsSync(dest)) {
    fs.copyFileSync(source, dest);
    return true;
  }

  const srcStat = fs.statSync(source);
  const destStat = fs.statSync(dest);
  if (srcStat.mtimeMs > destStat.mtimeMs || srcStat.size !== destStat.size) {
    fs.copyFileSync(source, dest);
    return true;
  }

  return false;
}

export function ensureBrandingAssets(): void {
  fs.mkdirSync(BRANDING_DIR, { recursive: true });
  fs.mkdirSync(ICONS_DIR, { recursive: true });

  // Placeholders uniquement s'il n'y a rien
  writeIfMissing(path.join(BRANDING_DIR, 'logo.png'), PLACEHOLDER_PNG);
  writeIfMissing(path.join(BRANDING_DIR, 'background.png'), BACKGROUND_PNG);

  for (const name of ['grass', 'diamond', 'nether', 'end', 'redstone', 'default']) {
    writeIfMissing(path.join(ICONS_DIR, `${name}.png`), PLACEHOLDER_PNG);
  }

  // Synchronise depuis client/assets (source de vérité du branding)
  const assetsRoot = findAssetsRoot();
  if (!assetsRoot) {
    console.warn('[branding] client/assets introuvable — placeholders conservés');
    return;
  }

  const synced: string[] = [];
  if (syncFile(path.join(assetsRoot, 'logo.png'), path.join(BRANDING_DIR, 'logo.png'))) {
    synced.push('logo.png');
  }
  if (syncFile(path.join(assetsRoot, 'background.png'), path.join(BRANDING_DIR, 'background.png'))) {
    synced.push('background.png');
  }

  const iconsSrc = path.join(assetsRoot, 'icons');
  if (fs.existsSync(iconsSrc)) {
    for (const entry of fs.readdirSync(iconsSrc)) {
      if (!entry.toLowerCase().endsWith('.png')) continue;
      if (syncFile(path.join(iconsSrc, entry), path.join(ICONS_DIR, entry))) {
        synced.push(`icons/${entry}`);
      }
    }
  }

  if (synced.length > 0) {
    console.log(`[branding] Assets mis à jour depuis ${assetsRoot}: ${synced.join(', ')}`);
  }
}
