// Tests du contrôle qualité des fiches (quality-core.js).
// Chaque test fabrique des fiches comme on en voit sur le terrain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreFiches } from '../quality-core.js';

const Q = [
  { id: 'zone', code: 'q1', type: 'single' },
  { id: 'taille', code: 'q4', type: 'number' },
  { id: 'bois', code: 'q6', type: 'yesno' },
  { id: 'fagots', code: 'q7', type: 'number', showIf: { q: 'bois', op: 'eq', value: 'Oui' } },
  { id: 'n1', code: 'n1', type: 'rating' }, { id: 'n2', code: 'n2', type: 'rating' }, { id: 'n3', code: 'n3', type: 'rating' },
  { id: 'com', code: 'q20', type: 'long' },
  { id: 'pos', code: 'gps', type: 'gps' },
];
let k = 0;
// Une fiche « normale » : 3 minutes, saisie en journée, réponses variées.
const fiche = (answers = {}, extra = {}) => {
  k++;
  return {
    id: 'r' + k, enumerator: 'Awa', client_created_at: '2026-12-18T10:00:00',
    ...extra,
    answers: { zone: k % 2 ? 'Urbaine' : 'Rurale', taille: 4 + (k % 5), bois: 'Oui', fagots: 5 + (k % 6),
               n1: '2', n2: '4', n3: '3', com: 'ras numéro ' + k, _meta: { t: 180 + k }, ...answers },
  };
};
const labels = r => r.flags.map(f => f.label);
const base = () => Array.from({ length: 8 }, () => fiche());

test('des fiches normales sont jugées fiables', () => {
  const r = scoreFiches(Q, base());
  for (const x of r) assert.equal(x.level, 'ok', `${x.s.id} : ${labels(x)}`);
});

test('doublon : deux fiches strictement identiques', () => {
  const a = fiche(), b = { ...fiche(), answers: { ...a.answers } };
  const r = scoreFiches(Q, [...base(), a, b]);
  assert.ok(labels(r.at(-1)).includes('Doublon'));
  assert.ok(labels(r.at(-2)).includes('Doublon'));
});

test('saisie trop rapide : 20 secondes alors que la médiane est d’environ 3 minutes', () => {
  const r = scoreFiches(Q, [...base(), fiche({ _meta: { t: 20 } })]);
  assert.ok(labels(r.at(-1)).includes('Saisie trop rapide'));
});

test('valeur atypique : 80 fagots par semaine', () => {
  const r = scoreFiches(Q, [...base(), fiche({ fagots: 80 })]);
  assert.ok(labels(r.at(-1)).includes('Valeur atypique'));
  assert.match(r.at(-1).flags.find(f => f.label === 'Valeur atypique').detail, /q7 = 80/);
});

test('notes identiques sur toutes les échelles', () => {
  const r = scoreFiches(Q, [...base(), fiche({ n1: '5', n2: '5', n3: '5' })]);
  assert.ok(labels(r.at(-1)).includes('Notes identiques partout'));
});

test('texte collé dans une réponse libre', () => {
  const texte = 'Le bois devient rare dans notre quartier et les prix augmentent chaque mois.';
  const r = scoreFiches(Q, [...base(), fiche({ com: texte, _meta: { t: 200, q: { com: { p: texte.length, k: 3 } } } })]);
  assert.ok(labels(r.at(-1)).includes('Texte collé'));
});

test('même texte recopié d’une fiche à l’autre', () => {
  const t = 'nous achetons le bois chez le vendeur du marché central deux fois par semaine et le prix a beaucoup augmenté depuis la dernière saison des pluies';
  const r = scoreFiches(Q, [...base(), fiche({ com: t }), fiche({ com: t + ' merci' })]);
  assert.ok(labels(r.at(-1)).includes('Texte repris d’une autre fiche'));
});

test('horaire inhabituel : saisie à 3 h du matin', () => {
  const r = scoreFiches(Q, [...base(), fiche({}, { client_created_at: '2026-12-18T03:10:00' })]);
  assert.ok(labels(r.at(-1)).includes('Horaire inhabituel'));
});

test('GPS imprécis, et trois fiches du même enquêteur au même endroit', () => {
  const ici = { lat: 14.7910, lon: -16.9359, acc: 8 };
  const r = scoreFiches(Q, [...base(), fiche({ pos: { ...ici, acc: 250 } }, { enumerator: 'Moussa' }),
    fiche({ pos: ici }, { enumerator: 'Fatou' }), fiche({ pos: { ...ici, lat: ici.lat + 0.00001 } }, { enumerator: 'Fatou' }),
    fiche({ pos: ici }, { enumerator: 'Fatou' })]);
  assert.ok(labels(r.at(-4)).includes('Position GPS imprécise'));
  assert.ok(labels(r.at(-1)).includes('Position répétée'));
});

test('non-réponses : les questions cachées par une condition ne comptent pas', () => {
  // Ménage sans bois : q7 est cachée, elle ne doit pas être comptée comme « sans réponse ».
  const sansBois = fiche({ bois: 'Non', fagots: undefined });
  const r = scoreFiches(Q, [...base(), sansBois]);
  assert.ok(!labels(r.at(-1)).includes('Nombreuses non-réponses'));
  const vide = fiche({ zone: '', taille: null, fagots: null, n1: null, n2: null, n3: null, com: '' });
  assert.ok(labels(scoreFiches(Q, [...base(), vide]).at(-1)).includes('Nombreuses non-réponses'));
});

test('score et niveaux : 100 moins les points retirés, jamais négatif', () => {
  const pire = fiche({ fagots: 80, n1: '5', n2: '5', n3: '5', _meta: { t: 5 } }, { client_created_at: '2026-12-18T02:00:00' });
  const r = scoreFiches(Q, [...base(), pire, { ...pire, id: 'copie' }]).at(-1);
  assert.equal(r.score, Math.max(0, 100 - r.flags.reduce((n, f) => n + f.pts, 0)));
  assert.ok(r.score >= 0);
  assert.equal(r.level, 'bad');
});
