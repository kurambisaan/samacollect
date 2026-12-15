// SamaCollect — règles de validation d'un formulaire importé (JSON).
// Fichier séparé de import.js pour pouvoir être testé automatiquement (voir tests/).
export const TYPES = ['text', 'long', 'number', 'single', 'multi', 'yesno', 'rating', 'date', 'gps', 'photo'];

export function clean(raw) {
  const f = raw && raw.form ? raw.form : raw;
  if (!f || typeof f.title !== 'string' || !Array.isArray(f.questions) || !f.questions.length) throw new Error('fichier non reconnu');
  const ids = new Set();
  const questions = f.questions.map((q, i) => {
    if (!q || typeof q.label !== 'string' || !TYPES.includes(q.type)) throw new Error(`question ${i + 1} invalide`);
    const id = String(q.id || ('i' + i)).replace(/[^\w-]/g, '').slice(0, 40) || 'i' + i;
    if (ids.has(id)) throw new Error(`identifiant en double : ${id}`); ids.add(id);
    return { id, code: String(q.code || 'q' + (i + 1)).slice(0, 30), label: q.label.slice(0, 500), hint: String(q.hint || '').slice(0, 500),
      type: q.type, required: !!q.required, personal: !!q.personal,
      options: Array.isArray(q.options) ? q.options.map(String).slice(0, 60) : [],
      min: typeof q.min === 'number' ? q.min : null, max: typeof q.max === 'number' ? q.max : null,
      showIf: q.showIf && ids.has(q.showIf.q) ? { q: q.showIf.q, op: String(q.showIf.op || 'eq'), value: q.showIf.value ?? '' } : null };
  });
  const s = v => String(v || '').slice(0, 200);
  return { title: f.title.slice(0, 200), description: String(f.description || '').slice(0, 4000), questions,
    settings: f.settings && typeof f.settings === 'object' ? { askEnumerator: !!f.settings.askEnumerator } : {},
    discipline: s(f.discipline), region: s(f.region), institution: s(f.institution), author_name: s(f.author_name) };
}
