import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const listed = [...sw.slice(sw.indexOf('const FILES'), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map((m) => m[1]);

function walk(dir) {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });
}

test('every app script is precached, or the app breaks offline', () => {
  const scripts = walk('js').filter((f) => f.endsWith('.js')).map((f) => `./${f}`);
  assert.ok(scripts.length >= 10);
  const missing = scripts.filter((f) => !listed.includes(f));
  assert.deepEqual(missing, [], `missing from sw.js FILES: ${missing.join(', ')}`);
});

test('every precached file exists, so cache.addAll cannot fail the whole install', () => {
  for (const f of listed) {
    if (f === './') continue;
    assert.ok(existsSync(join(root, f)), `${f} does not exist`);
  }
});

test('index.html links the stylesheet, manifest and icons that are precached', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const f of ['./css/style.css', './manifest.webmanifest', './icons/icon-180.png']) {
    assert.ok(listed.includes(f), `${f} not precached`);
    assert.ok(html.includes(f.slice(2)), `${f} not referenced in index.html`);
  }
});
