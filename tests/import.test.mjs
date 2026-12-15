// Tests de l'import de questionnaires JSON (import-rules.js)
// Lancer : node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clean, TYPES } from '../import-rules.js';

const modele = JSON.parse(readFileSync(new URL('../modele-controle-interne-marches-publics.json', import.meta.url), 'utf8'));

test('le modèle « marchés publics » fourni s’importe sans erreur', () => {
  const f = clean(modele);
  assert.equal(f.title, modele.form.title);
  assert.equal(f.questions.length, modele.form.questions.length);
  for (const q of f.questions) assert.ok(TYPES.includes(q.type), `type inconnu : ${q.type}`);
});

test('accepte un formulaire avec ou sans l’enveloppe { form: … }', () => {
  const form = { title: 'Test', questions: [{ label: 'Âge', type: 'number' }] };
  assert.deepEqual(clean(form), clean({ form }));
});

test('refuse un fichier qui n’est pas un questionnaire', () => {
  assert.throws(() => clean(null), /fichier non reconnu/);
  assert.throws(() => clean({ title: 'Sans questions', questions: [] }), /fichier non reconnu/);
  assert.throws(() => clean({ questions: [{ label: 'x', type: 'text' }] }), /fichier non reconnu/);
});

test('refuse un type de question inconnu', () => {
  assert.throws(() => clean({ title: 'T', questions: [{ label: 'x', type: 'video' }] }), /question 1 invalide/);
});

test('refuse deux questions avec le même identifiant', () => {
  const qs = [{ id: 'a', label: 'x', type: 'text' }, { id: 'a', label: 'y', type: 'text' }];
  assert.throws(() => clean({ title: 'T', questions: qs }), /identifiant en double : a/);
});

test('nettoie les identifiants et crée les codes manquants', () => {
  const f = clean({ title: 'T', questions: [{ id: 'q 1<script>', label: 'x', type: 'text' }, { label: 'y', type: 'yesno' }] });
  assert.equal(f.questions[0].id, 'q1script');
  assert.equal(f.questions[1].id, 'i1');
  assert.equal(f.questions[1].code, 'q2');
});

test('condition d’affichage : gardée si elle vise une question précédente, sinon retirée', () => {
  const f = clean({ title: 'T', questions: [
    { id: 'a', label: 'Fumez-vous ?', type: 'yesno' },
    { id: 'b', label: 'Combien ?', type: 'number', showIf: { q: 'a', value: 'oui' } },
    { id: 'c', label: 'Autre', type: 'text', showIf: { q: 'zzz', value: 1 } },
  ] });
  assert.deepEqual(f.questions[1].showIf, { q: 'a', op: 'eq', value: 'oui' });
  assert.equal(f.questions[2].showIf, null);
});

test('conserve le marquage « personnel » (exclu des données ouvertes)', () => {
  const f = clean({ title: 'T', questions: [{ label: 'Nom', type: 'text', personal: true }, { label: 'Âge', type: 'number' }] });
  assert.equal(f.questions[0].personal, true);
  assert.equal(f.questions[1].personal, false);
});

test('limite la longueur des textes', () => {
  const f = clean({ title: 'x'.repeat(500), description: 'd'.repeat(9000), questions: [{ label: 'l'.repeat(900), type: 'text' }] });
  assert.equal(f.title.length, 200);
  assert.equal(f.description.length, 4000);
  assert.equal(f.questions[0].label.length, 500);
});
