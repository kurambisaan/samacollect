// Vérifie que le service worker (sw.js) met bien en cache exactement les fichiers
// chargés par index.html, avec les mêmes numéros de version (?v…).
// Sinon, l'application hors ligne garderait une ancienne version ou ne démarrerait pas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = read('index.html');
const sw = read('sw.js');
const precache = [...sw.matchAll(/"\.\/([^"]*)"/g)].map(m => m[1]);

test('chaque fichier local de index.html est dans la liste PRECACHE de sw.js', () => {
  const locaux = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])
    .filter(u => !/^(https?:|#|data:)/.test(u));
  for (const u of locaux) assert.ok(precache.includes(u), `${u} manque dans PRECACHE (sw.js)`);
});

test('les modules importés par app.js, import.js et backup.js sont aussi en cache', () => {
  const imports = ['app.js', 'extras.js', 'export-core.js', 'quality-core.js', 'import.js', 'kobo-import.js', 'backup.js'].flatMap(f => [...read(f).matchAll(/from '\.\/([^']+)'/g)].map(m => m[1]));
  for (const u of imports) assert.ok(precache.includes(u), `${u} manque dans PRECACHE (sw.js)`);
});

test('chaque fichier de PRECACHE existe dans le dépôt', () => {
  for (const u of precache.filter(Boolean)) {
    const fichier = u.split('?')[0];
    assert.doesNotThrow(() => read(fichier), `fichier introuvable : ${fichier}`);
  }
});
