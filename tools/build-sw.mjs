// Prepara o app para publicar: lista os arquivos de static/, calcula um hash do conteúdo e escreve
// a lista de pré-cache e a versão em static/sw.js (e a versão em static/version.js).
// Rode:  npm run build   (o test-js.sh já roda). Rode antes de publicar a pasta static/.
// Mudou qualquer arquivo -> muda o hash -> o service worker novo "espera" e a tela mostra "Atualizar".
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const STATIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'static');
const SW = path.join(STATIC_DIR, 'sw.js');
const VERSION_JS = path.join(STATIC_DIR, 'version.js');
const START = '/* BUILD:START */', END = '/* BUILD:END */';
// não entram na lista nem no hash: o próprio sw.js (o navegador o busca sozinho) e arquivos do sistema
const SKIP = new Set(['sw.js', '.DS_Store']);

function walk(dir, base = '') {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const rel = base ? `${base}/${name}` : name;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full, rel));
    else if (!SKIP.has(name)) out.push(rel);
  }
  return out;
}

/** Arquivos que o app precisa para abrir offline (caminhos relativos a static/, em ordem). */
export function listFiles() { return walk(STATIC_DIR); }

/** Hash do conteúdo de todos os arquivos (menos version.js, que carrega o próprio hash). */
export function computeVersion(files = listFiles()) {
  const h = createHash('sha256');
  for (const f of files) {
    if (f === 'version.js') continue;
    h.update(f + '\0');
    h.update(readFileSync(path.join(STATIC_DIR, f)));
    h.update('\0');
  }
  return h.digest('hex').slice(0, 12);
}

export function swBlock(version, files) {
  return `${START}\nconst VERSION = ${JSON.stringify(version)};\nconst PRECACHE = ${JSON.stringify(files, null, 2)};\n${END}`;
}
export function versionJs(version) {
  return `// Escrito por tools/build-sw.mjs: identifica esta versão do app (vai dentro dos backups).\nexport const APP_VERSION = ${JSON.stringify(version)};\n`;
}

/** Aplica no texto do sw.js (usado pelo build e pelo teste que confere se está em dia). */
export function renderSw(src, version, files) {
  const a = src.indexOf(START), b = src.indexOf(END);
  if (a < 0 || b < 0) throw new Error('sw.js sem os marcadores BUILD:START / BUILD:END');
  return src.slice(0, a) + swBlock(version, files) + src.slice(b + END.length);
}

export function build() {
  const files = listFiles();
  const version = computeVersion(files);
  writeFileSync(VERSION_JS, versionJs(version));
  writeFileSync(SW, renderSw(readFileSync(SW, 'utf8'), version, files));
  return { version, files };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { version, files } = build();
  console.log(`Lembra ${version}: ${files.length} arquivos no pré-cache (static/sw.js e static/version.js atualizados)`);
}
