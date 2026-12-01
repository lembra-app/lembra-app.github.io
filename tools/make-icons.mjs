// Gera os ícones PNG a partir de static/icon.svg (rode: npm run icons). Os PNGs ficam versionados
// em static/icons/; só precisa rodar de novo se o icon.svg mudar.
//   icon-192.png / icon-512.png   cantos arredondados (purpose "any")
//   icon-maskable-512.png         fundo até a borda + desenho a 80% (zona segura do "maskable")
//   apple-touch-icon.png (180)    fundo até a borda: o iOS arredonda sozinho e pinta de preto o que for transparente
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'static', 'icons');
mkdirSync(outDir, { recursive: true });

// tira o bloco <metadata> (manifesto C2PA gigante, inútil num ícone)
const svg = readFileSync(path.join(root, 'static', 'icon.svg'), 'utf8').replace(/<metadata>[\s\S]*?<\/metadata>/g, '');
const BG = /<rect width="512" height="512" rx="\d+" fill="([^"]+)"\/>/;
const m = svg.match(BG);
if (!m) throw new Error('icon.svg mudou: ajuste a expressão que acha o fundo em tools/make-icons.mjs');
const fill = m[1];
const inner = svg.replace(BG, '').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const wrap = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${body}</svg>`;

const variants = {
  'icon-192.png': { svg: svg, size: 192 },
  'icon-512.png': { svg: svg, size: 512 },
  'apple-touch-icon.png': { svg: wrap(`<rect width="512" height="512" fill="${fill}"/>${inner}`), size: 180 },
  'icon-maskable-512.png': {
    svg: wrap(`<rect width="512" height="512" fill="${fill}"/><g transform="translate(256 256) scale(.8) translate(-256 -256)">${inner}</g>`),
    size: 512,
  },
};

for (const [name, v] of Object.entries(variants)) {
  const png = new Resvg(v.svg, { fitTo: { mode: 'width', value: v.size } }).render().asPng();
  writeFileSync(path.join(outDir, name), png);
  console.log(`static/icons/${name}  ${v.size}x${v.size}  ${png.length} bytes`);
}
