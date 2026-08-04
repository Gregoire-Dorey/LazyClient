import fs from 'fs';
import path from 'path';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const BRANDING_DIR = path.join(DATA_DIR, 'branding');
const ICONS_DIR = path.join(BRANDING_DIR, 'icons');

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

export function ensureBrandingAssets(): void {
  writeIfMissing(path.join(BRANDING_DIR, 'logo.png'), PLACEHOLDER_PNG);
  writeIfMissing(path.join(BRANDING_DIR, 'background.png'), BACKGROUND_PNG);

  for (const name of ['grass', 'diamond', 'nether', 'end', 'redstone', 'default']) {
    writeIfMissing(path.join(ICONS_DIR, `${name}.png`), PLACEHOLDER_PNG);
  }
}
