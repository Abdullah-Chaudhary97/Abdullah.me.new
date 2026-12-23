// Cuts the variable fonts down to the glyphs this site actually uses.
// Run once after changing fonts:  npm run fonts
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import subsetFont from 'subset-font';

const chars =
  Array.from({ length: 0x7e - 0x20 + 1 }, (_, i) => String.fromCharCode(0x20 + i)).join('') +
  ' —–’‘“”•·↗→←↓↑©✦×…°';

const fonts = [
  ['@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2', 'mona-sans.woff2'],
];

await mkdir(new URL('../public/fonts/', import.meta.url), { recursive: true });

for (const [src, out, variationAxes] of fonts) {
  const input = await readFile(new URL(`../node_modules/${src}`, import.meta.url));
  const result = await subsetFont(input, chars, { targetFormat: 'woff2', variationAxes });
  await writeFile(new URL(`../public/fonts/${out}`, import.meta.url), result);
  console.log(`${out}: ${(input.length / 1024).toFixed(1)} KB -> ${(result.length / 1024).toFixed(1)} KB`);
}
