// SamaCollect — file d'attente hors ligne (logique pure, sans navigateur, testable).
//
// Deux règles protègent les réponses du terrain :
// 1. Les modifications de la file passent l'une après l'autre (verrou) : une réponse
//    enregistrée pendant qu'une synchronisation se termine n'est jamais écrasée.
// 2. Une réponse ne quitte la file que si le serveur l'a reçue (ou l'avait déjà),
//    ou si elle est refusée pour de bon : elle part alors dans « rejected », jamais perdue.

// Erreurs définitives : formulaire clôturé ou supprimé (RLS), données invalides…
export const isRejection = msg =>
  /row-level security|violates|permission denied|not.?null|invalid input|volumineuse/i.test(msg || '');

// Code PostgreSQL « clé déjà existante » : la réponse est déjà sur le serveur.
export const isDuplicate = err => !!err && String(err.code) === '23505';

const errText = e => (e && (e.message || e.error_description || String(e))) || '';

/**
 * Crée une file persistante.
 * @param {() => any[]} read                   contenu actuel de la file
 * @param {(v:any[]) => Promise<void>} write   enregistre la nouvelle file (IndexedDB…)
 *                                             puis la rend visible à read()
 */
export function createQueue(read, write) {
  let chain = Promise.resolve();
  return {
    get: () => read(),
    /** Applique fn à la version la plus récente de la file, puis l'enregistre. */
    update(fn) {
      const run = chain.then(async () => {
        const next = fn(read().slice());
        await write(next);
        return next;
      });
      chain = run.catch(() => {}); // une écriture ratée ne bloque pas les suivantes
      return run;
    },
    add(item) { return this.update(q => q.concat([item])); },
    removeIds(ids) { return this.update(q => q.filter(e => !ids.has(e.id))); },
  };
}

/**
 * Envoie chaque réponse de la liste.
 * @param {any[]} list
 * @param {{ upload?: (item:any) => Promise<void>, insert: (item:any) => Promise<{error?:any}> }} api
 * @returns {Promise<{ sent:Set<string>, rejected:any[], kept:number }>}
 *   sent     : ids à retirer de la file (envoyées, déjà présentes ou refusées)
 *   rejected : réponses refusées pour de bon, avec la raison
 *   kept     : réponses gardées pour un prochain essai (réseau)
 */
export async function syncList(list, api, now = () => new Date()) {
  const sent = new Set(), rejected = [];
  let kept = 0;
  const reject = (item, reason) => {
    rejected.push({ ...item, rejected_at: now().toISOString(), reason });
    sent.add(item.id);
  };
  for (const item of list) {
    try {
      if (api.upload) await api.upload(item);
    } catch (e) {
      if (isRejection(errText(e))) reject(item, errText(e)); else kept++;
      continue;
    }
    let error;
    try {
      ({ error } = (await api.insert(item)) || {});
    } catch (e) {
      error = e;
    }
    if (!error || isDuplicate(error)) sent.add(item.id);
    else if (isRejection(errText(error))) reject(item, errText(error));
    else kept++;
  }
  return { sent, rejected, kept };
}
