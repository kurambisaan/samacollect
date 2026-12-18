// Tests des règles des questions (questions-core.js) : conditions « afficher si… »,
// codes automatiques, choix possibles, protection du texte affiché.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isVisible, isEmpty, nextCode, newQuestion, choicesOf, escapeHtml, safeName, PERSONAL_BY_DEFAULT } from '../questions-core.js';

const cond = (q, op, value) => ({ showIf: { q, op, value } });

test('sans condition, la question est toujours affichée', () => {
  assert.equal(isVisible({ showIf: null }, {}), true);
  assert.equal(isVisible({}, { q1: 'x' }), true);
});

test('condition « est égal à » : Oui / Non', () => {
  const q7 = cond('q6', 'eq', 'Oui');
  assert.equal(isVisible(q7, { q6: 'Oui' }), true);
  assert.equal(isVisible(q7, { q6: 'Non' }), false);
  assert.equal(isVisible(q7, {}), false, 'pas encore de réponse à q6 : question cachée');
});

test('condition « est différent de » et choix multiples', () => {
  assert.equal(isVisible(cond('q16', 'neq', 'Gaz'), { q16: ['Électricité'] }), true);
  assert.equal(isVisible(cond('q16', 'neq', 'Gaz'), { q16: ['Gaz', 'Électricité'] }), false);
  assert.equal(isVisible(cond('q16', 'eq', 'Gaz'), { q16: ['Gaz', 'Électricité'] }), true);
});

test('conditions sur un nombre : supérieur / inférieur', () => {
  assert.equal(isVisible(cond('q4', 'gt', '10'), { q4: 12 }), true);
  assert.equal(isVisible(cond('q4', 'gt', '10'), { q4: '9' }), false);
  assert.equal(isVisible(cond('q4', 'lt', '3'), { q4: 2 }), true);
  assert.equal(isVisible(cond('q4', 'lt', '3'), { q4: 3 }), false);
});

test('condition « a une réponse »', () => {
  const c = { showIf: { q: 'q20', op: 'answered' } };
  assert.equal(isVisible(c, { q20: 'un commentaire' }), true);
  assert.equal(isVisible(c, { q20: '' }), false);
  assert.equal(isVisible(c, { q20: [] }), false);
  assert.equal(isVisible(c, { q20: 0 }), true, 'zéro est une vraie réponse');
});

test('réponse vide : rien, texte vide, liste vide — mais pas zéro', () => {
  for (const v of [null, undefined, '', []]) assert.equal(isEmpty(v), true);
  for (const v of [0, '0', ['a'], 'non']) assert.equal(isEmpty(v), false);
});

test('questionnaire bois-énergie : q7 à q15 cachées pour un ménage sans bois', () => {
  const fichier = JSON.parse(readFileSync(new URL('../modeles/menages-bois-energie-thies.json', import.meta.url), 'utf8'));
  const qs = (fichier.form || fichier).questions;
  const visibles = rep => qs.filter(q => isVisible(q, rep)).map(q => q.code);
  const sansBois = visibles({ q6: 'Non' }), avecBois = visibles({ q6: 'Oui' });
  assert.ok(!sansBois.includes('q7') && !sansBois.includes('sacs_charbon') && !sansBois.includes('q15'));
  assert.ok(sansBois.includes('q16') && sansBois.includes('q20'), 'les questions générales restent');
  assert.equal(avecBois.length, qs.length, 'avec du bois, toutes les questions s’affichent');
});

test('codes automatiques : q + (plus grand numéro + 1)', () => {
  assert.equal(nextCode([]), 'q1');
  assert.equal(nextCode([{ code: 'q1' }, { code: 'q7' }, { code: 'quartier' }]), 'q8');
  const n = newQuestion([{ code: 'q2' }], 'gps');
  assert.equal(n.code, 'q3');
  assert.equal(n.type, 'gps');
  assert.equal(n.personal, true, 'une position GPS est une donnée personnelle par défaut');
  assert.equal(n.required, false);
  assert.notEqual(newQuestion([]).id, newQuestion([]).id);
  assert.equal(PERSONAL_BY_DEFAULT('number'), false);
});

test('choix possibles selon le type', () => {
  assert.deepEqual(choicesOf({ type: 'yesno' }), ['Oui', 'Non']);
  assert.deepEqual(choicesOf({ type: 'rating' }), ['1', '2', '3', '4', '5']);
  assert.deepEqual(choicesOf({ type: 'single', options: ['Bois', 'Charbon'] }), ['Bois', 'Charbon']);
  assert.deepEqual(choicesOf({ type: 'multi' }), []);
});

test('le texte saisi par un répondant ne peut pas injecter de code dans la page', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.equal(escapeHtml("l'école"), 'l&#39;école');
  assert.equal(escapeHtml(null), '');
});

test('noms de fichiers d’export sans accents', () => {
  assert.equal(safeName('Usage du bois-énergie à Thiès'), 'Usage_du_bois_energie_a_Thies');
  assert.equal(safeName(''), 'donnees');
  assert.ok(safeName('x'.repeat(80)).length <= 50);
});
