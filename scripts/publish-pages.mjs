import { execFileSync } from 'node:child_process';
import { accessSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Trabaja con un índice separado. El árbol de main y los cambios locales quedan intactos.
const cwd = resolve('dist/pages/browser');
copyFileSync('dist/pages/3rdpartylicenses.txt', resolve(cwd, '3rdpartylicenses.txt'));
for (const file of ['.nojekyll', 'index.html', 'ngsw.json', 'api/perfumes.json']) {
  accessSync(resolve(cwd, file));
}
const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { encoding:'utf8' }).trim();
const env = { ...process.env, GIT_DIR:gitDir, GIT_WORK_TREE:cwd,
  GIT_INDEX_FILE:resolve('dist/pages/publish.index') };
function git(...args) {
  return execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.fsmonitor=false', ...args],
    { cwd, env, encoding:'utf8' }).trim();
}

const ref = 'refs/heads/gh-pages';
const parent = git('ls-remote', '--heads', 'origin', ref).split(/\s/)[0];
if (parent) git('fetch', 'origin', ref);
git('read-tree', '--empty');
git('add', '--', '.nojekyll', '3rdpartylicenses.txt', 'index.html', 'manifest.webmanifest', '*.js', '*.css',
  'ngsw.json', 'icon*.png', 'icon.svg', 'img', 'media', 'api', 'scan');
const files = git('ls-files').split('\n');
const allowed = [
  /^scan\/(?:embeddings\.bin|mobilenet\.tflite|vision_wasm_internal\.(?:js|wasm)|worker\.min\.js|tesseract-core-lstm\.wasm\.js|eng\.traineddata\.gz|licenses\.txt)$/,
  /^(?:\.nojekyll|3rdpartylicenses\.txt|index\.html|manifest\.webmanifest|ngsw\.json|icon(?:-\d+\.png|\.svg))$/,
  /^[\w-]+(?:\.min)?\.(?:js|css)$/,
  /^media\/[\w.-]+\.woff2$/,
  /^img\/[\w-]+\.webp$/,
  /^api\/perfumes(?:\/[a-z0-9-]+)?\.json$/,
  /^api\/(?:photos|ingredients)\/[a-z0-9-]+\.webp$/
];
for (const file of files) {
  if (!allowed.some(pattern => pattern.test(file))) throw Error('Archivo inesperado: ' + file);
}
const tree = git('write-tree');
const commit = git('commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'Actualiza Sillage en GitHub Pages');
console.log(files.length, 'archivos, commit', commit);
git('push', 'origin', commit + ':' + ref);
