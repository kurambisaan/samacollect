// Tests de l'import KoboToolbox (kobo-core.js). Toutes les données sont inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readXlsx, readCsv, readJson, convert, titleFromFile } from '../kobo-core.js';
import { clean } from '../import-rules.js';
import { toCsv } from '../export-core.js';

const HEAD = ['start', 'end', 'g/enqueteur', 'gps', '_gps_latitude', '_gps_longitude', '_gps_altitude', '_gps_precision', 'consentement', 'g/zone', 'g/age', 'g/comb/bois', 'g/comb/gaz', 'g/remarque', 'g/nom_repondant', 'g/note', 'deviceid', '_id', '_uuid'];
const line = (i, consent = 'oui') => ['2026-11-02T10:00:00', '2026-11-02T10:10:00', 'Awa', '14.79 -16.93 0 12', 14.79, -16.93, 0, 12, consent,
  ...(consent === 'oui' ? [i % 2 ? 'est' : 'ouest', 20 + i, 1, i % 2, `Remarque libre numéro ${i}`, 'Fatou'] : [null, null, null, null, null, null]), null, 'x', i, 'u' + i];
const ROWS = [HEAD, ...[1, 2, 3, 4, 5, 6].map(i => line(i)), line(7, 'non')];
const byCode = r => Object.fromEntries(r.form.questions.map(q => [q.code, q]));

test('reconnaît les types et donne un formulaire valide', () => {
  const r = convert(ROWS, { title: 'T' }), q = byCode(r);
  assert.deepEqual(Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v.type])),
    { gps: 'gps', consentement: 'yesno', zone: 'single', age: 'number', comb: 'multi', remarque: 'text', nom_repondant: 'text' });
  assert.deepEqual(clean(r.form).questions, r.form.questions);
});

test('convertit les réponses : choix multiples, GPS, enquêteur, durée', () => {
  const r = convert(ROWS), q = byCode(r), s = r.submissions[1];
  assert.deepEqual(s.answers[q.comb.id], ['bois']);
  assert.deepEqual(s.answers[q.gps.id], { lat: 14.79, lon: -16.93, acc: 12 });
  assert.equal(s.answers[q.consentement.id], 'Oui');
  assert.equal(s.answers._meta.t, 600);
  assert.equal(s.enumerator, 'Awa');
  assert.equal(s.client_created_at, '2026-11-02T10:10:00.000Z');
  assert.ok(!q.enqueteur, 'le nom de l’enquêteur ne doit pas devenir une question');
});

test('écarte les refus de consentement par défaut', () => {
  assert.equal(convert(ROWS).submissions.length, 6);
  assert.equal(convert(ROWS).report.refusals, 1);
  assert.equal(convert(ROWS, { skipRefusals: false }).submissions.length, 7);
});

test('marque comme personnels le GPS, les textes libres et les noms', () => {
  const q = byCode(convert(ROWS));
  assert.deepEqual(Object.values(q).filter(x => x.personal).map(x => x.code).sort(), ['gps', 'nom_repondant', 'remarque']);
});

test('ne reprend ni les colonnes techniques ni les colonnes vides', () => {
  const r = convert(ROWS);
  assert.deepEqual(r.report.empty, ['note']);
  assert.ok(!r.form.questions.some(q => /device|uuid|latitude/.test(q.code)));
});

test('deux questions de même nom dans des groupes différents gardent des codes distincts', () => {
  const r = convert([['a/x', 'b/x', '_id'], [5, 7, 1], [6, 8, 2]]);
  assert.deepEqual(r.form.questions.map(q => q.code), ['x', 'x_2']);
});

test('lit un CSV Kobo : point-virgule, guillemets, retour à la ligne', () => {
  const { rows } = readCsv('\ufeff"_id";"note";"tel"\r\n"1";"a ""b""; c\nd";"0771112233"\r\n"2";"";"0771112244"\r\n');
  assert.deepEqual(rows, [['_id', 'note', 'tel'], ['1', 'a "b"; c\nd', '0771112233'], ['2', null, '0771112244']]);
  const q = byCode(convert(rows));
  assert.equal(q.tel.type, 'text'); assert.equal(q.tel.personal, true);
});

test('lit le JSON de l’API Kobo et ses choix multiples', () => {
  const results = [1, 2, 3, 4].map(i => ({ _id: i, 'g/comb': i % 2 ? 'bois gaz' : 'gaz', 'g/age': String(20 + i), _attachments: [] }));
  const { rows, partial } = readJson({ count: 4, next: null, results });
  assert.equal(partial, false);
  const r = convert(rows), q = byCode(r);
  assert.equal(q.age.type, 'number');
  assert.deepEqual(r.submissions[0].answers[q.comb.id], ['bois', 'gaz']);
});

test('signale un JSON incomplet et les groupes répétés', () => {
  const r = readJson({ count: 200, next: 'https://…', results: [{ _id: 1, a: '1', membres: [{ x: 1 }] }] });
  assert.equal(r.partial, 200); assert.deepEqual(r.otherSheets, ['membres']);
});

test('refuse un fichier qui ne vient pas de Kobo', () => {
  assert.throws(() => convert([['nom', 'age'], ['A', 3]]), /export Kobo/);
  assert.throws(() => convert([['_id', 'age']]), /aucune réponse/);
  assert.throws(() => readJson({ form: {} }), /aucune réponse Kobo/);
});

test('nettoie le titre tiré du nom de fichier', () => {
  assert.equal(titleFromFile('Enquête_Test_-_all_versions_-_False_-_2026-12-05-12-40-07.xlsx'), 'Enquête Test');
});

function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), d = deflateRawSync(Buffer.from(text)), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(d.length, 18); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, d); dir.push(c, n); at += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(dir.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  const b = Buffer.concat([...parts, cd, end]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}

test('lit un fichier Excel : dates, textes partagés, cellules vides', async () => {
  const { rows, otherSheets } = await readXlsx(zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="A" sheetId="1" r:id="rId1"/><sheet name="membres" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>',
    'xl/sharedStrings.xml': '<sst><si><t>jour</t></si><si><t>É &amp; l&apos;eau</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>_id</t></is></c></row><row r="2"><c r="A2" s="1"><v>46328</v></c><c r="B2" s="1"/><c r="C2"><v>5</v></c><c r="D2" t="s"><v>1</v></c></row></sheetData></worksheet>',
  }));
  assert.deepEqual(rows[0], ['jour', null, '_id']);
  assert.equal(rows[1][0].toISOString().slice(0, 10), '2026-11-02');
  assert.deepEqual(rows[1].slice(1), [null, 5, "É & l'eau"]);
  assert.deepEqual(otherSheets, ['membres']);
});

test('les réponses importées se ré-exportent en CSV', () => {
  const r = convert(ROWS);
  const csv = toCsv(r.form.questions, r.submissions.map((s, i) => ({ id: 'r' + i, ...s })), { useCodes: true, withEnum: true });
  assert.equal(csv.split('\r\n').length, 7);
});

test('fichier sans les heures : ni durée ni horaire inventés', () => {
  const rows = ROWS.map((r, i) => i ? ['2026-11-02', '2026-11-02', ...r.slice(2)] : r), r = convert(rows);
  assert.equal(r.report.noHours, true);
  assert.equal(r.submissions[0].answers._meta.t, undefined);
  assert.equal(r.submissions[0].client_created_at, '2026-11-02T12:00:00.000Z');
  assert.equal(convert(ROWS).report.noHours, false);
});
