// SamaCollect — construction du fichier de sauvegarde (sans accès réseau, testable).
// Format : { samacollect, type: "sauvegarde", exported_at, account, forms: [ { form, submissions } ] }
// Chaque élément de « forms » contient { form: … } : il peut être ré-importé tel quel
// (après extraction) avec le bouton « Importer ».
export const BACKUP_VERSION = 1;

export function makeBackup(forms, submissionsByForm, account = '', now = new Date()) {
  const list = (forms || []).map(f => ({
    form: f,
    submissions: (submissionsByForm && submissionsByForm[f.id]) || [],
  }));
  return {
    samacollect: BACKUP_VERSION,
    type: 'sauvegarde',
    exported_at: now.toISOString(),
    account,
    totals: { forms: list.length, submissions: list.reduce((n, x) => n + x.submissions.length, 0) },
    note: 'Les photos ne sont pas incluses : seul leur chemin (« photo:… ») figure dans les réponses.',
    forms: list,
  };
}

export function backupFileName(now = new Date()) {
  return `samacollect-sauvegarde-${now.toISOString().slice(0, 10)}.json`;
}
