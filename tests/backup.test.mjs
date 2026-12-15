// Tests du fichier de sauvegarde (backup-core.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, backupFileName } from '../backup-core.js';
import { clean } from '../import-rules.js';

const forms = [
  { id: 'f1', title: 'Enquête ménages', questions: [{ id: 'a', label: 'Âge', type: 'number' }] },
  { id: 'f2', title: 'Brouillon', questions: [{ id: 'b', label: 'Nom', type: 'text' }] },
];
const subs = { f1: [{ id: 's1', form_id: 'f1', answers: { a: 30 } }, { id: 's2', form_id: 'f1', answers: { a: 41 } }] };
const date = new Date('2026-12-15T18:00:00Z');

test('regroupe chaque formulaire avec ses réponses et compte le total', () => {
  const b = makeBackup(forms, subs, 'ku@exemple.sn', date);
  assert.equal(b.type, 'sauvegarde');
  assert.equal(b.exported_at, '2026-12-15T18:00:00.000Z');
  assert.deepEqual(b.totals, { forms: 2, submissions: 2 });
  assert.equal(b.forms[0].submissions.length, 2);
  assert.deepEqual(b.forms[1].submissions, []);
});

test('un compte sans formulaire donne une sauvegarde vide mais valide', () => {
  const b = makeBackup([], {}, '', date);
  assert.deepEqual(b.totals, { forms: 0, submissions: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(b)).forms, []);
});

test('chaque formulaire sauvegardé peut être ré-importé', () => {
  const b = makeBackup(forms, subs, '', date);
  for (const x of b.forms) assert.doesNotThrow(() => clean({ form: x.form }));
});

test('nom du fichier daté', () => {
  assert.equal(backupFileName(date), 'samacollect-sauvegarde-2026-12-15.json');
});
