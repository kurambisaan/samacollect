// Tests de la file d'attente hors ligne (queue-core.js).
// Ils simulent le terrain : réseau qui coupe, formulaire clôturé, réponse envoyée deux fois,
// enquêteur qui valide un questionnaire pendant que le téléphone se synchronise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue, syncList, isRejection } from '../queue-core.js';

// Stockage simulé, avec une écriture lente comme IndexedDB sur un vieux téléphone.
function memoryStore(initial = [], delay = 5) {
  let saved = initial.slice(), live = initial.slice();
  const queue = createQueue(() => live, async v => {
    await new Promise(r => setTimeout(r, delay));
    saved = v; live = v;
  });
  return { queue, saved: () => saved };
}
const rep = id => ({ id, form_id: 'f1', answers: { q1: 'oui' } });

test('une réponse enregistrée pendant la fin d’une synchronisation n’est pas perdue', async () => {
  const { queue, saved } = memoryStore([rep('a'), rep('b')]);
  // La synchronisation a envoyé a et b et les retire ;
  // au même moment l'enquêteur valide c.
  await Promise.all([queue.removeIds(new Set(['a', 'b'])), queue.add(rep('c'))]);
  assert.deepEqual(saved().map(r => r.id), ['c']);
  // Dans l'autre ordre aussi.
  const s2 = memoryStore([rep('a')]);
  await Promise.all([s2.queue.add(rep('d')), s2.queue.removeIds(new Set(['a']))]);
  assert.deepEqual(s2.saved().map(r => r.id), ['d']);
});

test('l’ancienne méthode (lire puis écrire sans verrou) perdait la réponse — preuve du bug corrigé', async () => {
  let live = [rep('a')], saved = live;
  const write = async v => { await new Promise(r => setTimeout(r, 5)); saved = v; live = v; };
  const ajout = live.concat([rep('c')]);          // l'enquêteur valide c
  const retrait = live.filter(r => r.id !== 'a'); // la synchro retire a, sans voir c
  await Promise.all([write(ajout), write(retrait)]);
  assert.equal(saved.some(r => r.id === 'c'), false, 'sans verrou, c disparaît');
});

test('une écriture ratée (mémoire pleine) ne bloque pas les suivantes', async () => {
  let live = [], fail = true;
  const q = createQueue(() => live, async v => { if (fail) { fail = false; throw new Error('QuotaExceededError'); } live = v; });
  await assert.rejects(q.add(rep('a')));
  await q.add(rep('b'));
  assert.deepEqual(live.map(r => r.id), ['b']);
});

test('réponses envoyées : retirées de la file', async () => {
  const r = await syncList([rep('a'), rep('b')], { insert: async () => ({ error: null }) });
  assert.deepEqual([...r.sent], ['a', 'b']);
  assert.equal(r.rejected.length, 0);
  assert.equal(r.kept, 0);
});

test('réponse déjà reçue par le serveur (envoyée deux fois) : comptée comme envoyée, pas en double', async () => {
  const serveur = new Map();
  const insert = async item => {
    if (serveur.has(item.id)) return { error: { code: '23505', message: 'duplicate key value' } };
    serveur.set(item.id, item); return { error: null };
  };
  await syncList([rep('a')], { insert });
  const r = await syncList([rep('a')], { insert }); // le téléphone renvoie a
  assert.deepEqual([...r.sent], ['a']);
  assert.equal(serveur.size, 1);
  assert.equal(r.rejected.length, 0);
});

test('formulaire clôturé pendant la collecte : réponse mise de côté, jamais perdue', async () => {
  const r = await syncList([rep('a')], {
    insert: async () => ({ error: { code: '42501', message: 'new row violates row-level security policy' } }),
  }, () => new Date('2026-12-18T10:00:00Z'));
  assert.deepEqual([...r.sent], ['a']);
  assert.equal(r.rejected.length, 1);
  assert.equal(r.rejected[0].answers.q1, 'oui', 'les réponses sont conservées');
  assert.equal(r.rejected[0].rejected_at, '2026-12-18T10:00:00.000Z');
  assert.match(r.rejected[0].reason, /row-level security/);
});

test('réseau coupé pendant l’envoi : la réponse reste dans la file', async () => {
  const r = await syncList([rep('a'), rep('b')], {
    insert: async item => item.id === 'a' ? { error: { message: 'Failed to fetch' } } : { error: null },
  });
  assert.deepEqual([...r.sent], ['b']);
  assert.equal(r.kept, 1);
});

test('erreur imprévue (exception) : la synchronisation continue avec les réponses suivantes', async () => {
  const r = await syncList([rep('a'), rep('b')], {
    insert: async item => { if (item.id === 'a') throw new TypeError('NetworkError'); return { error: null }; },
  });
  assert.deepEqual([...r.sent], ['b']);
  assert.equal(r.kept, 1);
});

test('photo trop volumineuse refusée : réponse mise de côté ; photo en échec réseau : réponse gardée', async () => {
  const r = await syncList([rep('a'), rep('b')], {
    upload: async item => {
      if (item.id === 'a') throw new Error('Photo trop volumineuse');
      throw new Error('Failed to fetch');
    },
    insert: async () => { throw new Error('ne doit pas être appelé'); },
  });
  assert.deepEqual([...r.sent], ['a']);
  assert.equal(r.rejected.length, 1);
  assert.equal(r.kept, 1);
});

test('reconnaissance des refus définitifs', () => {
  assert.ok(isRejection('permission denied for table submissions'));
  assert.ok(isRejection('null value in column "form_id" violates not-null constraint'));
  assert.ok(!isRejection('Failed to fetch'));
  assert.ok(!isRejection(''));
});

test('scénario complet : collecte hors ligne toute la journée puis retour du réseau', async () => {
  const { queue, saved } = memoryStore([], 1);
  const serveur = new Map();
  for (let i = 1; i <= 20; i++) await queue.add(rep('r' + i)); // 20 ménages, sans réseau
  assert.equal(saved().length, 20);
  let coupure = true; // le réseau revient… puis coupe au milieu
  const insert = async item => {
    if (item.id === 'r11' && coupure) { coupure = false; return { error: { message: 'Failed to fetch' } }; }
    if (serveur.has(item.id)) return { error: { code: '23505' } };
    serveur.set(item.id, item); return { error: null };
  };
  let r = await syncList(queue.get().slice(), { insert });
  await Promise.all([queue.removeIds(r.sent), queue.add(rep('r21'))]); // un ménage de plus pendant l'envoi
  assert.deepEqual(saved().map(x => x.id).sort(), ['r11', 'r21']);
  r = await syncList(queue.get().slice(), { insert });
  await queue.removeIds(r.sent);
  assert.equal(saved().length, 0);
  assert.equal(serveur.size, 21, 'les 21 ménages sont sur le serveur, chacun une seule fois');
});
