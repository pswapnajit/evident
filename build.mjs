// Bundles the Custom UI into static/app/dist (what Forge serves) and a local preview into static/app/dev.
import { build } from 'esbuild';
import fs from 'node:fs';

const src = 'static/app/src';
for (const [out, extra] of [['static/app/dist', false], ['static/app/dev', true]]) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  await build({ entryPoints: [`${src}/main.js`], bundle: true, minify: !extra, format: 'iife', target: 'es2020', outfile: `${out}/main.js`, logLevel: 'warning', ...(extra ? { alias: { '@forge/bridge': `./${src}/bridge-stub.js` } } : {}) });
  fs.copyFileSync(`${src}/style.css`, `${out}/style.css`);
  fs.copyFileSync(`${src}/icon.svg`, `${out}/icon.svg`);
  let html = fs.readFileSync(`${src}/index.html`, 'utf8');
  if (extra) {
    await build({ entryPoints: [`${src}/mock.js`], bundle: true, format: 'iife', target: 'es2020', outfile: `${out}/mock.js`, logLevel: 'warning' });
    html = html.replace('<script src="./main.js"></script>', '<script src="./mock.js"></script>\n    <script src="./main.js"></script>');
  }
  fs.writeFileSync(`${out}/index.html`, html);
}
console.log('built static/app/dist and static/app/dev');
