// Site estático + service worker: a lista de pré-cache bate com os arquivos de static/ e o SW se comporta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { STATIC_DIR, listFiles, computeVersion, renderSw, versionJs } from '../../tools/build-sw.mjs';

const read = (f) => readFileSync(path.join(STATIC_DIR, f), 'utf8');
const swSrc = read('sw.js');
const precache = () => JSON.parse(swSrc.match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]);
const version = () => swSrc.match(/const VERSION = "([^"]+)"/)[1];

test('a lista de pré-cache do sw.js bate com os arquivos de static/', () => {
  const files = listFiles();
  assert.deepEqual([...precache()].sort(), [...files].sort());
  for (const must of ['index.html', 'style.css', 'app.js', 'pwa.js', 'backup.js', 'local-api.js', 'store.js', 'scheduler.js',
    'version.js', 'manifest.webmanifest', 'icon.svg', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png',
    'icons/icon-maskable-512.png']) assert.ok(precache().includes(must), `falta ${must}`);
  assert.ok(precache().some((f) => f.startsWith('fonts/') && f.endsWith('.woff2')));
  assert.ok(!precache().includes('sw.js'));
});

test('sw.js e version.js estão em dia com o conteúdo (rode "npm run build" se falhar)', () => {
  const files = listFiles(), v = computeVersion(files);
  assert.equal(version(), v, 'a versão do sw.js está velha: rode npm run build');
  assert.equal(renderSw(swSrc, v, files), swSrc);
  assert.equal(read('version.js'), versionJs(v));
});

test('a versão muda quando um arquivo muda', () => {
  const files = listFiles();
  assert.match(computeVersion(files), /^[0-9a-f]{12}$/);
  assert.notEqual(computeVersion(files), computeVersion(files.filter((f) => f !== 'style.css')));
});

test('index.html: caminhos relativos e tudo o que referencia existe', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 6);
  for (const r of refs) {
    assert.ok(!r.startsWith('/') && !/^https?:/.test(r), `caminho não relativo: ${r}`);
    assert.ok(existsSync(path.join(STATIC_DIR, r)), `não existe: ${r}`);
    assert.ok(precache().includes(r), `fora do pré-cache: ${r}`);
  }
  assert.ok(!html.includes('importmap') && !html.includes('?v='));
  for (const needle of ['apple-touch-icon', 'apple-mobile-web-app-capable', 'apple-mobile-web-app-title" content="Lembra"',
    'apple-mobile-web-app-status-bar-style', 'viewport-fit=cover']) assert.ok(html.includes(needle), needle);
  assert.ok(html.indexOf('src="theme.js"') < html.indexOf('style.css'), 'tema antes do CSS (sem piscar)');
});

test('CSP: só o próprio site, sem script inline', () => {
  const html = read('index.html');
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m, 'falta o CSP');
  const csp = Object.fromEntries(m[1].split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v.join(' ')]));
  assert.deepEqual(csp, {
    'default-src': "'self'", 'script-src': "'self'", 'style-src': "'self' 'unsafe-inline'", 'img-src': "'self' blob: data:",
    'font-src': "'self'", 'connect-src': "'self'", 'worker-src': "'self'", 'manifest-src': "'self'", 'object-src': "'none'",
    'base-uri': "'self'", 'form-action': "'none'",
  });
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), 'CSP antes de qualquer script');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'script inline seria bloqueado pelo CSP');
  assert.ok(!/ on[a-z]+="/.test(html));
});

test('nenhum arquivo do app chama algo fora do próprio site', () => {
  for (const f of listFiles().filter((x) => /\.(js|css|html|webmanifest)$/.test(x) && x !== 'sw.js')) {
    const txt = read(f);
    const urls = [...txt.matchAll(/https?:\/\/[^\s"'`)<>]+/g)].map((m) => m[0]).filter((u) => !/w3\.org|c2pa\.org|lucide\.dev|IP-do-Mac/.test(u));
    assert.deepEqual(urls, [], f);
    assert.ok(!/(fetch|import)\(\s*['"`]\//.test(txt), `${f}: caminho absoluto`);
  }
});

test('manifest completo e ícones existem com o tamanho certo', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual([m.name, m.short_name, m.display, m.start_url, m.scope, m.lang, m.background_color, m.theme_color],
    ['Lembra', 'Lembra', 'standalone', '.', '.', 'pt-BR', '#ffffff', '#ffffff']);
  const png = (f) => { const b = readFileSync(path.join(STATIC_DIR, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  const byPurpose = (p, s) => m.icons.find((i) => i.purpose === p && i.sizes === `${s}x${s}` && i.type === 'image/png');
  assert.ok(byPurpose('any', 192) && byPurpose('any', 512) && byPurpose('maskable', 512));
  for (const i of m.icons.filter((x) => x.type === 'image/png')) {
    const n = Number(i.sizes.split('x')[0]);
    assert.deepEqual(png(i.src), [n, n], i.src);
  }
  assert.deepEqual(png('icons/apple-touch-icon.png'), [180, 180]);
});

// ---- comportamento do service worker, com um ambiente de mentira ----
function loadSw({ files = precache(), existing = [] } = {}) {
  const handlers = {}, store = new Map(existing.map((k) => [k, new Map()]));
  const caches = {
    keys: async () => [...store.keys()],
    delete: async (k) => store.delete(k),
    open: async (k) => {
      if (!store.has(k)) store.set(k, new Map());
      const m = store.get(k);
      return {
        put: async (u, r) => { m.set(new URL(u, 'https://x.test/').href, r); },
        match: async (req, opts) => {
          const u = new URL(typeof req === 'string' ? req : req.url, 'https://x.test/');
          if (opts && opts.ignoreSearch) u.search = '';
          return m.get(u.href);
        },
      };
    },
  };
  const fetched = [];
  const ctx = {
    self: { addEventListener: (t, f) => { handlers[t] = f; }, location: { origin: 'https://x.test' },
      clients: { claim: async () => {} }, skipWaiting: () => { ctx.skipped = true; } },
    caches, URL, Promise, Response,
    Request: class { constructor(u, o) { this.url = new URL(u, 'https://x.test/').href; this.opts = o; } },
    fetch: async (r) => { fetched.push(r.url || r); return { ok: true, url: r.url || r, body: 'net' }; },
    console,
  };
  vm.runInNewContext(swSrc, ctx);
  const run = async (type, ev = {}) => { let p; await handlers[type]({ waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; }, ...ev }); return p; };
  return { run, store, fetched, ctx };
}

test('SW: instala guardando tudo, apaga caches antigos e fica esperando até pedirem para ativar', async () => {
  const sw = loadSw({ existing: ['lembra-antiga', 'outro-app'] });
  await sw.run('install');
  const mine = [...sw.store.keys()].find((k) => k === `lembra-${version()}`);
  assert.ok(mine);
  assert.equal(sw.store.get(mine).size, precache().length);
  assert.ok(!sw.ctx.skipped, 'não pode ativar sozinho');
  await sw.run('activate');
  assert.deepEqual([...sw.store.keys()].sort(), [mine, 'outro-app'].sort());
  await sw.run('message', { data: { type: 'SKIP_WAITING' } });
  assert.ok(sw.ctx.skipped);
});

test('SW: offline = cache primeiro; abrir o app entrega o index.html guardado', async () => {
  const sw = loadSw();
  await sw.run('install');
  const before = sw.fetched.length;
  const css = await sw.run('fetch', { request: { method: 'GET', url: 'https://x.test/style.css?v=1', mode: 'no-cors' } });
  assert.ok(css && css.body === 'net' && sw.fetched.length === before, 'veio do cache, sem rede');
  const nav = await sw.run('fetch', { request: { method: 'GET', url: 'https://x.test/qualquer/coisa', mode: 'navigate' } });
  assert.equal(new URL(nav.url).pathname.endsWith('index.html'), true);
  assert.equal(sw.fetched.length, before);
  // pedido de fora do site e POST não são do SW
  assert.equal(await sw.run('fetch', { request: { method: 'GET', url: 'https://outro.site/x.js', mode: 'cors' } }), undefined);
  assert.equal(await sw.run('fetch', { request: { method: 'POST', url: 'https://x.test/x', mode: 'cors' } }), undefined);
});
