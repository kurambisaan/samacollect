// Mesure les performances du détecteur YAAKOBIND? sur un corpus étiqueté.
// Usage : node outils/evaluer-detecteur.mjs [dossier du corpus]
//   <corpus>/ia/*.txt      textes générés par IA
//   <corpus>/humain/*.txt  textes écrits par des personnes (idéalement avant novembre 2022)
// Les textes humains personnels restent sur l'ordinateur : le dossier humain/ n'est pas envoyé sur GitHub.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { detectStyle } from '../analyse-core.js';

const dir = process.argv[2] || new URL('./corpus', import.meta.url).pathname;
const lire = sous => {
  const d = join(dir, sous);
  return existsSync(d) ? readdirSync(d).filter(f => f.endsWith('.txt')).sort()
    .map(f => ({ f, r: detectStyle(readFileSync(join(d, f), 'utf8')) })).filter(x => x.r.words >= 30) : [];
};
const ia = lire('ia'), hu = lire('humain');
const SEUILS = [35, 45, 60];
const pct = (n, d) => d ? Math.round(100 * n / d) + ' %' : '–';

for (const [nom, l] of [['IA', ia], ['HUMAIN', hu]]) {
  console.log(`\n== ${nom} (${l.length} textes) ==`);
  for (const x of l) console.log(String(x.r.score).padStart(3), x.f.padEnd(34), x.r.signals.join(' ; ').slice(0, 110));
}
console.log('\n== Performances ==');
for (const s of SEUILS) {
  const detect = ia.filter(x => x.r.score >= s).length, faux = hu.filter(x => x.r.score >= s).length;
  console.log(`seuil ${s} : IA détectée ${pct(detect, ia.length)}  |  humains accusés à tort ${pct(faux, hu.length)}`);
}
// AUC : probabilité qu'un texte IA ait un score plus élevé qu'un texte humain.
if (ia.length && hu.length) {
  let w = 0;
  for (const a of ia) for (const h of hu) w += a.r.score > h.r.score ? 1 : a.r.score === h.r.score ? 0.5 : 0;
  console.log('AUC (1 = parfait, 0,5 = hasard) :', (w / (ia.length * hu.length)).toFixed(2));
}
