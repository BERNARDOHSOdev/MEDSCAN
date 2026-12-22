// Copies the PDF reader to public/vendor/pdfjs, from where the site loads it
// on demand. Renamed to .js so every static server sends the right type.
const fs = require('node:fs');
const path = require('node:path');

const source = path.dirname(require.resolve('pdfjs-dist/package.json'));
const target = path.join(__dirname, '..', 'public', 'vendor', 'pdfjs');
fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });
for (const name of ['pdf', 'pdf.worker']) fs.copyFileSync(path.join(source, 'legacy', 'build', `${name}.min.mjs`), path.join(target, `${name}.min.js`));
for (const folder of ['cmaps', 'standard_fonts', 'wasm']) fs.cpSync(path.join(source, folder), path.join(target, folder), { recursive: true });
fs.copyFileSync(path.join(source, 'LICENSE'), path.join(target, 'LICENSE'));
