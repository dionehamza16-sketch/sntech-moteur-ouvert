import * as esbuild from 'esbuild';
import fs from 'node:fs';
const T = JSON.parse(fs.readFileSync('replica/design/tokens.json'));
const vars = ':root{' + Object.entries(T.color).map(([k, v]) => `--${k}:${v}`).join(';') + `;--font:${T.font.sans};--radius-md:${T.radius.md}px;--radius-lg:${T.radius.lg}px}`;
fs.writeFileSync('replica/design/tokens.css', vars + '\n');
const common = { bundle: true, minify: true, write: false, legalComments: 'inline' };
const js = (await esbuild.build({ ...common, entryPoints: ['src/main.js'], format: 'iife' })).outputFiles[0].text;
const css = (await esbuild.build({ ...common, entryPoints: ['src/style.css'], loader: { '.woff2': 'dataurl', '.woff': 'empty' } })).outputFiles[0].text;
const html = fs.readFileSync('src/page.html', 'utf8')
  .replace('/*CSS*/', () => vars + css)
  .replace('/*JS*/', () => js.replace(/<\/script/g, '<\\/script'));
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' Ko');
