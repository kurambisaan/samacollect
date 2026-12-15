// Vérifie chaque questionnaire modèle : il doit s'importer sans erreur
// et respecter les règles de qualité décrites dans .github/agents/assistant-enquete.agent.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { clean, TYPES } from '../import-rules.js';

const root = new URL('../', import.meta.url);
const fichiers = ['modele-controle-interne-marches-publics.json',
  ...(existsSync(new URL('modeles/', root)) ? readdirSync(new URL('modeles/', root)).filter(f => f.endsWith('.json')).map(f => 'modeles/' + f) : [])];
const OPS = ['eq', 'neq', 'gt', 'lt', 'answered'];

for (const f of fichiers) {
  test(`modèle ${f}`, () => {
    const brut = JSON.parse(readFileSync(new URL(f, root), 'utf8'));
    const form = brut.form || brut;
    assert.doesNotThrow(() => clean(brut), 'le fichier doit s’importer');
    const vus = new Map(), codes = new Set();
    form.questions.forEach((q, i) => {
      const ou = `question ${i + 1} (${q.id || '?'})`;
      assert.ok(q.id, `${ou} : id manquant`);
      assert.ok(/^[\w-]{1,40}$/.test(q.id), `${ou} : id invalide`);
      assert.ok(!vus.has(q.id), `${ou} : id en double`);
      if (q.code) { assert.ok(!codes.has(q.code), `${ou} : code en double`); codes.add(q.code); }
      assert.ok(TYPES.includes(q.type), `${ou} : type inconnu ${q.type}`);
      assert.ok(q.label && q.label.trim().length > 0, `${ou} : intitulé vide`);
      if (['single', 'multi'].includes(q.type)) assert.ok((q.options || []).length >= 2, `${ou} : il faut au moins 2 options`);
      if (q.showIf) {
        const cible = vus.get(q.showIf.q);
        assert.ok(cible, `${ou} : la condition doit viser une question placée avant`);
        assert.ok(OPS.includes(q.showIf.op || 'eq'), `${ou} : opérateur de condition inconnu`);
        const op = q.showIf.op || 'eq';
        if (['eq', 'neq'].includes(op)) {
          if (cible.type === 'yesno') assert.ok(['Oui', 'Non'].includes(q.showIf.value), `${ou} : valeur attendue « Oui » ou « Non »`);
          if (['single', 'multi'].includes(cible.type)) assert.ok(cible.options.includes(q.showIf.value), `${ou} : valeur absente des options de ${cible.id}`);
        }
        if (['gt', 'lt'].includes(op)) assert.ok(['number', 'rating'].includes(cible.type), `${ou} : « gt »/« lt » seulement après un nombre ou une échelle`);
      }
      vus.set(q.id, q);
    });
  });
}
