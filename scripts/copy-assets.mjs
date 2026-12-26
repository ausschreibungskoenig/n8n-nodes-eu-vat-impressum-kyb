import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const assets = [
  [
    'nodes/EuVatImpressumKyb/euVatImpressumKyb.svg',
    'dist/nodes/EuVatImpressumKyb/euVatImpressumKyb.svg',
  ],
  [
    'nodes/EuVatImpressumKyb/EuVatImpressumKyb.node.json',
    'dist/nodes/EuVatImpressumKyb/EuVatImpressumKyb.node.json',
  ],
];

for (const [srcRel, destRel] of assets) {
  const src = resolve(rootDir, srcRel);
  const dest = resolve(rootDir, destRel);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
}

console.log(`Copied ${assets.length} node assets into dist/`);
