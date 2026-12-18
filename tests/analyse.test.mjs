// Tests des calculs d'analyse (analyse-core.js) : statistiques, valeurs aberrantes,
// contrôle qualité (textes copiés, GPS) et détecteur YAAKOBIND?.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stats, outlierTest, trigrams, jaccard, distanceMeters, detectStyle } from '../analyse-core.js';

const proche = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

test('statistiques descriptives : moyenne, médiane, quartiles, écart-type', () => {
  const r = stats([4, 1, 3, 2, 5]);
  assert.equal(r.n, 5);
  assert.equal(r.sum, 15);
  assert.equal(r.mean, 3);
  assert.equal(r.med, 3);
  assert.equal(r.q1, 2);
  assert.equal(r.q3, 4);
  assert.equal(r.min, 1);
  assert.equal(r.max, 5);
  proche(r.sd, Math.sqrt(2.5)); // écart-type d'échantillon (n − 1)
  assert.equal(stats([2, 4]).med, 3, 'médiane d’un nombre pair de valeurs');
  assert.equal(stats([7]).sd, 0);
});

test('les données d’origine ne sont pas modifiées par le tri', () => {
  const d = [3, 1, 2];
  stats(d);
  assert.deepEqual(d, [3, 1, 2]);
});

test('valeur aberrante : 80 fagots par semaine parmi des ménages à 5-12', () => {
  const fagots = [5, 7, 6, 8, 10, 12, 7, 80];
  const estAberrante = outlierTest(fagots);
  assert.equal(estAberrante(80), true);
  assert.equal(estAberrante(8), false);
  assert.equal(outlierTest([1, 2, 99])(99), false, 'moins de 6 valeurs : pas de jugement');
  assert.equal(outlierTest([5, 5, 5, 5, 5, 5])(9), false, 'aucune dispersion : pas de jugement');
});

test('textes copiés-collés entre fiches : similarité des suites de 3 mots', () => {
  const a = trigrams('Le bois coûte de plus en plus cher au marché de Thiès');
  const b = trigrams('le bois coûte de plus en plus cher au marché de Thiès !');
  const c = trigrams('Nous utilisons surtout le gaz pour la cuisine du soir');
  assert.equal(jaccard(a, b), 1);
  assert.equal(jaccard(a, c), 0);
  assert.equal(jaccard(a, new Set()), 0);
});

test('distance GPS entre deux fiches (Thiès – Mbour à vol d’oiseau ≈ 41 km)', () => {
  const thies = { lat: 14.7910, lon: -16.9359 }, mbour = { lat: 14.4198, lon: -16.9631 };
  const d = distanceMeters(thies, mbour);
  assert.ok(d > 40000 && d < 45000, `distance obtenue : ${Math.round(d)} m`);
  assert.equal(distanceMeters(thies, thies), 0);
});

test('YAAKOBIND? : un texte court n’est jamais jugé', () => {
  const r = detectStyle('En conclusion, il est important de noter que le bois est cher.');
  assert.equal(r.score, 0);
  assert.ok(r.words < 30);
});

test('YAAKOBIND? : formules types et listes font monter l’indice, un témoignage spontané non', () => {
  const genere = [
    'En conclusion, il est important de noter que le bois-énergie joue un rôle crucial dans les ménages.',
    'Par ailleurs, il convient de noter que cette ressource constitue un enjeu majeur pour la région.',
    'En outre, force est de constater que les politiques publiques contribue à favoriser la transition.',
    'Néanmoins, il est essentiel de renforcer les capacités des acteurs locaux de manière durable.',
  ].join(' ');
  const temoignage = 'moi je prends le bois chez le vendeur à côté, des fois c\'est cher, des fois non. '
    + 'quand il pleut on trouve pas. mon mari ramène du charbon le vendredi, ça dure trois jours à peu près, '
    + 'après on se débrouille avec ce qui reste, et le gaz on en a pas toujours';
  const g = detectStyle(genere), t = detectStyle(temoignage);
  assert.ok(g.words >= 30 && t.words >= 30);
  assert.ok(g.score > t.score, `généré ${g.score} / témoignage ${t.score}`);
  assert.ok(g.signals.some(s => s.startsWith('formules')));
  assert.ok(g.score <= 100);
});

// Cas relevés lors de la revue du détecteur (décembre 2026).
const ELEVE = "Tout d'abord, la déforestation touche fortement la région de Thiès. Les ménages coupent du bois pour cuisiner. Par ailleurs, les charbonniers viennent de loin pour vendre leur production en ville. Néanmoins, certaines familles commencent à utiliser le gaz butane. En outre, l'État a lancé des programmes de reboisement dans plusieurs communes. En conclusion, le problème du bois-énergie reste entier.";
const ORAL = "nous en sommes là depuis des années. le bois on l'achète au marché, des fois on le ramasse en brousse avec les enfants. le gaz c'est cher, la bouteille de six kilos a augmenté. ma voisine elle a un foyer jambar, moi j'ai pas encore les moyens, inch'allah l'année prochaine";
const WORD_DOC = "La commune de Fandène – située à l'est de Thiès – compte une vingtaine de villages. Les femmes y parcourent souvent plusieurs kilomètres pour trouver du bois mort. Selon le chef de village, la situation s'est aggravée depuis 2015. Les arbres se font rares autour des habitations et il faut désormais aller jusqu'à la forêt classée.";
const GENERE = "Le bois-énergie joue un rôle crucial dans la vie quotidienne des ménages de Thiès. Il est important de noter que cette ressource constitue un enjeu majeur pour la durabilité environnementale. Par ailleurs, la raréfaction des ressources forestières contribue à fragiliser les équilibres écologiques. En outre, il convient de noter que les politiques publiques doivent favoriser la transition énergétique. En somme, une approche intégrée s'avère essentielle.";

test('revue : une copie d’élève avec les connecteurs appris en classe reste « style humain » (< 35)', () => {
  const r = detectStyle(ELEVE);
  assert.ok(r.score < 35, `score ${r.score} : ${r.signals}`);
  assert.ok(r.signals.some(s => s.startsWith('connecteurs scolaires')), 'les connecteurs sont signalés, mais pèsent peu');
});

test('revue : un texte généré typique reste « fortement automatique » (≥ 60)', () => {
  const r = detectStyle(GENERE);
  assert.ok(r.score >= 60, `score ${r.score}`);
  assert.ok(detectStyle(GENERE).score > detectStyle(ELEVE).score + 30);
});

test('revue : « nous en sommes » n’est pas la formule « en somme »', () => {
  const r = detectStyle(ORAL);
  assert.ok(!r.signals.join(' ').includes('en somme'), r.signals.join(' ; '));
  assert.ok(r.score < 20);
});

test('revue : le tiret « – » ajouté par Word n’est pas pénalisé, le tiret cadratin « — » oui', () => {
  assert.ok(!detectStyle(WORD_DOC).signals.some(s => s.startsWith('tirets')));
  assert.ok(detectStyle(WORD_DOC.replace(/–/g, '—')).signals.some(s => s.startsWith('tirets')));
  assert.ok(detectStyle(WORD_DOC).score < 20);
});

test('revue : la régularité des phrases n’est jugée qu’à partir de 5 phrases', () => {
  const quatre = 'Le bois coûte vraiment très cher au grand marché central de Thiès cette année. '.repeat(4);
  assert.ok(!detectStyle(quatre).signals.some(s => s.includes('régulière')));
});

test('corpus : les phrases longues des rapports humains ne sont plus pénalisées', () => {
  const rapport = "Au cours de la mission effectuée du 5 au 9 novembre 2012 dans la région de Kédougou, la délégation de la DEEG a rencontré les autorités administratives, les partenaires du programme conjoint et les groupements de femmes de Bandafassi, de Fongolimbi et de Salémata, afin de faire le point sur l'exécution des activités prévues dans le plan de travail annuel et sur les difficultés rencontrées par les bénéficiaires.";
  const r = detectStyle(rapport);
  assert.ok(!r.signals.some(s => s.includes('longues')));
  assert.ok(r.score < 20, `score ${r.score}`);
});

test('corpus : la densité de vocabulaire fréquent chez les IA est signalée', () => {
  const r = detectStyle(GENERE);
  assert.ok(r.signals.some(s => s.startsWith('vocabulaire fréquent chez les IA')));
  assert.ok(!detectStyle(ELEVE).signals.some(s => s.startsWith('vocabulaire fréquent')), 'pas chez l’élève');
});

// Réponse de Google en mode IA copiée-collée (envoyée par Ku, décembre 2026).
const COLLE_GOOGLE = `La fusillade (ou massacre) de Thiaroye a eu lieu le 1er décembre 1944 au camp militaire de Thiaroye, à une quinzaine de kilomètres de Dakar, au Sénégal : l'armée coloniale française a ouvert le feu sur des tirailleurs africains démobilisés de la Seconde Guerre mondiale qui réclamaient leurs arriérés de solde et primes de captivité. Pour un aperçu complet, consultez [Wikipédia](https://www.google.com/goto?url=CAESagHE). [[1](https://www.google.com/goto?url=CAESag), [2](https://www.google.com/goto?url=CAESpw)]

Si tu veux creuser un angle précis, dis-moi ce qui t'intéresse le plus :`;

test('copier-coller depuis un assistant IA : traces repérées, verdict « fortement automatique »', () => {
  const r = detectStyle(COLLE_GOOGLE);
  assert.ok(r.score >= 60, `score ${r.score}`);
  assert.ok(r.signals.some(s => s.startsWith('traces de copier-coller')));
});

test('traces de copier-coller : pas de fausse alerte sur un mémoire ou un courriel humain', () => {
  const memoire = "Plusieurs études ont montré que la consommation de bois-énergie augmente avec la taille du ménage [1, 2]. Selon le rapport du PROGEDE de 2008, les femmes consacrent en moyenne deux heures par jour à la collecte du bois [3]. Ces résultats rejoignent ceux observés dans la région de Kaolack par Cissokho en 2014 [4, 5].";
  const courriel = "Bonjour Madame Thiam, je vous transmets le rapport de la réunion de jeudi dernier avec les enseignants de Mbour. N'hésitez pas à me contacter si vous avez des questions, je vous répondrai dès mon retour au bureau lundi. Voici le programme : accueil à 9 h, travaux de groupe à 10 h, restitution à midi.";
  for (const t of [memoire, courriel]) assert.ok(!detectStyle(t).signals.some(s => s.startsWith('traces')), t.slice(0, 40));
});
