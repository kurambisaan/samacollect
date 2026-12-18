// Tests des fichiers d'export (export-core.js) : CSV pour Excel, dictionnaire, JSON, GeoJSON.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, dictionaryCsv, toJson, toGeoJson, displayValue, photoPath } from '../export-core.js';

const questions = [
  { id: 'a', code: 'q1', label: 'Zone', type: 'single', options: ['Urbaine', 'Rurale'] },
  { id: 'b', code: 'q7', label: 'Fagots par semaine', type: 'number', showIf: { q: 'c', op: 'eq', value: 'Oui' } },
  { id: 'c', code: 'q6', label: 'Bois-énergie ?', type: 'yesno', required: true },
  { id: 'd', code: 'q9', label: 'Usages', type: 'multi', options: ['Cuisine', 'Chauffage'] },
  { id: 'e', code: 'pos', label: 'Position', type: 'gps' },
  { id: 'f', code: 'photo', label: 'Foyer', type: 'photo' },
  { id: 'g', code: 'q20', label: 'Commentaire', type: 'long' },
];
const reponses = [{
  id: 'r1', client_created_at: '2026-12-18T09:30:00Z', enumerator: 'Coura',
  answers: { a: 'Urbaine', b: 7.5, c: 'Oui', d: ['Cuisine', 'Chauffage'], e: { lat: 14.79, lon: -16.93, acc: 12 },
             f: 'photo:form/r1/f.jpg', g: 'Le bois est cher; "trop" cher\nsurtout en hivernage' },
}];
const lignes = csv => csv.replace(/^\ufeff/, '').split('\r\n');

test('CSV pour Excel en français : BOM, point-virgule, virgule décimale', () => {
  const csv = toCsv(questions, reponses, { useCodes: true, withEnum: true });
  assert.ok(csv.startsWith('\ufeff'), 'BOM UTF-8 pour que les accents s’affichent dans Excel');
  const [entete] = lignes(csv);
  assert.equal(entete, 'id;date;enqueteur;q1;q7;q6;q9;pos_lat;pos_lon;pos_acc;photo;q20');
  assert.ok(csv.includes(';7,5;'), 'virgule décimale');
  assert.ok(csv.includes(';14,79;-16,93;12;'), 'GPS en trois colonnes');
  assert.ok(csv.includes(';Cuisine | Chauffage;'), 'choix multiples séparés par « | »');
  assert.ok(csv.includes(';form/r1/f.jpg;'), 'chemin de la photo');
  assert.ok(csv.includes('"Le bois est cher; ""trop"" cher\nsurtout en hivernage"'), 'texte protégé par des guillemets');
});

test('CSV avec intitulés et sans enquêteur', () => {
  const [entete] = lignes(toCsv(questions, reponses, { useCodes: false, withEnum: false }));
  assert.ok(entete.startsWith('id;date;Zone;Fagots par semaine;'));
  assert.ok(entete.includes('Position (latitude);Position (longitude);Position (précision m)'));
  assert.ok(!entete.includes('enqueteur'));
});

test('dictionnaire des variables : modalités et condition d’affichage', () => {
  const l = lignes(dictionaryCsv(questions));
  assert.equal(l[0], 'code;intitule;type;modalites;obligatoire;condition_affichage');
  assert.equal(l[1], 'q1;Zone;Choix unique;Urbaine | Rurale;non;');
  assert.equal(l[2], 'q7;Fagots par semaine;Nombre;;non;q6 est égal à Oui');
  assert.equal(l[3], 'q6;Bois-énergie ?;Oui / Non;Oui | Non;oui;');
});

test('JSON : codes des questions comme clés, réponses manquantes à null', () => {
  const d = JSON.parse(toJson(questions, [...reponses, { id: 'r2', created_at: '2026-12-18T10:00:00Z', answers: {} }]));
  assert.equal(d[0].q7, 7.5);
  assert.equal(d[0].date, '2026-12-18T09:30:00Z');
  assert.equal(d[1].q1, null);
  assert.equal(d[1].date, '2026-12-18T10:00:00Z');
});

test('GeoJSON : un point par réponse localisée, longitude avant latitude, sans photo', () => {
  const g = JSON.parse(toGeoJson(questions, [...reponses, { id: 'r2', answers: {} }]));
  assert.equal(g.type, 'FeatureCollection');
  assert.equal(g.features.length, 1, 'la réponse sans GPS est ignorée');
  assert.deepEqual(g.features[0].geometry.coordinates, [-16.93, 14.79]);
  assert.equal(g.features[0].properties.precision_m, 12);
  assert.equal(g.features[0].properties.q9, 'Cuisine | Chauffage');
  assert.ok(!('photo' in g.features[0].properties));
});

test('affichage simple des réponses', () => {
  assert.equal(displayValue(['a', 'b']), 'a, b');
  assert.equal(displayValue({ lat: 1, lon: 2 }), '1, 2');
  assert.equal(displayValue(null), '');
  assert.equal(displayValue(0), '0');
  assert.equal(photoPath('photo:x/y.jpg'), 'x/y.jpg');
  assert.equal(photoPath('texte'), '');
});
