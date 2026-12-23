// SamaCollect — lecture d'un export KoboToolbox (sans navigateur, testable).
// Accepte : Excel (.xlsx), CSV et JSON (API v2 : { results: [...] }).
// Tout se fait sur l'appareil : aucune bibliothèque extérieure, aucun appel à une IA.

/* ---------- 1. Lecture des fichiers → [en-têtes, ...lignes] ---------- */

const unxml = s => s.replace(/&(?:lt|gt|quot|apos|amp|#x[\da-f]+|#\d+);/gi, e => {
  const n = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' }[e.toLowerCase()];
  return n ?? String.fromCodePoint(/^&#x/i.test(e) ? parseInt(e.slice(3), 16) : parseInt(e.slice(2), 10));
});
const texts = xml => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unxml(m[1])).join('');
const attr = (tag, name) => { const m = tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? unxml(m[1]) : null; };

/** Ouvre une archive ZIP (un .xlsx en est une) : renvoie une fonction qui lit un fichier en texte. */
function openZip(buffer) {
  const v = new DataView(buffer), u8 = new Uint8Array(buffer), dec = new TextDecoder();
  let e = u8.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('fichier Excel illisible');
  const files = new Map();
  for (let i = 0, p = v.getUint32(e + 16, true), n = v.getUint16(e + 10, true); i < n; i++) {
    const nl = v.getUint16(p + 28, true);
    files.set(dec.decode(u8.subarray(p + 46, p + 46 + nl)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async name => {
    const f = files.get(name); if (!f) return '';
    const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
    const raw = u8.slice(start, start + f.size);
    if (f.method === 0) return dec.decode(raw);
    return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}

const colIndex = ref => { let n = 0; for (const c of ref.match(/^[A-Z]+/)[0]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };

/** Première feuille d'un .xlsx. Les cellules au format date deviennent des objets Date (UTC). */
export async function readXlsx(buffer) {
  const read = openZip(buffer);
  const [book, rels, styles, shared] = await Promise.all(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/sharedStrings.xml'].map(read));
  const sheets = book.match(/<sheet\s[^>]*>/g) || [];
  if (!sheets.length) throw new Error('fichier Excel illisible');
  const rel = (rels.match(/<Relationship\s[^>]*>/g) || []).find(r => attr(r, 'Id') === attr(sheets[0], 'r:id'));
  const target = rel ? attr(rel, 'Target') : 'worksheets/sheet1.xml';
  const xml = await read(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
  const strings = [...shared.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  const custom = Object.fromEntries((styles.match(/<numFmt\s[^>]*>/g) || []).map(t => [attr(t, 'numFmtId'), attr(t, 'formatCode')]));
  const isDate = ((styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/) || [''])[0].match(/<xf\s[^>]*>/g) || []).map(t => {
    const id = attr(t, 'numFmtId');
    return (+id >= 14 && +id <= 22) || /[yd]/i.test((custom[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, ''));
  });
  const rows = [];
  for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const row = [];
    for (const c of (r[1] || '').matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const t = attr(c[1], 't'), body = c[2] || '', val = (body.match(/<v[^>]*>([\s\S]*?)<\/v>/) || [])[1];
      let x = null;
      if (t === 'inlineStr') x = texts(body);
      else if (val == null) x = null;
      else if (t === 's') x = strings[+val] ?? '';
      else if (t === 'b') x = +val;
      else if (t === 'str') x = unxml(val);
      else if (t === 'd') x = new Date(val);
      else if (t !== 'e') x = isDate[+(attr(c[1], 's') || 0)] ? new Date(Math.round((+val - 25569) * 86400000)) : +val;
      row[colIndex(attr(c[1], 'r'))] = x === '' ? null : x;
    }
    if (row.some(x => x != null)) rows.push(Array.from(row, x => x ?? null));
  }
  return { rows, otherSheets: sheets.slice(1).map(s => attr(s, 'name')) };
}

/** CSV avec point-virgule (format Kobo), virgule ou tabulation. */
export function readCsv(text) {
  text = text.replace(/^\ufeff/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [';', ',', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', quoted = false;
  const endCell = () => { row.push(cell === '' ? null : cell); cell = ''; };
  const endRow = () => { endCell(); if (row.some(x => x != null)) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) endRow();
  return { rows, otherSheets: [] };
}

/** JSON de l'API Kobo : { results: [...] } ou directement une liste de réponses. */
export function readJson(data) {
  const list = Array.isArray(data) ? data : data?.results;
  if (!Array.isArray(list) || !list.length || typeof list[0] !== 'object') throw new Error('aucune réponse Kobo dans ce fichier JSON');
  const head = [], pos = new Map(), nested = new Set();
  for (const r of list) for (const [k, v] of Object.entries(r)) {
    if (v && typeof v === 'object') { if (!k.startsWith('_') && v.length !== 0) nested.add(k); }
    else if (!pos.has(k)) { pos.set(k, head.length); head.push(k); }
  }
  const rows = list.map(r => head.map(k => r[k] === '' || r[k] == null || typeof r[k] === 'object' ? null : r[k]));
  return { rows: [head, ...rows], otherSheets: [...nested], partial: !Array.isArray(data) && data.next ? data.count || true : false };
}

export async function readFile(name, buffer) {
  if (/\.xlsx$/i.test(name)) return readXlsx(buffer);
  const text = new TextDecoder().decode(buffer);
  if (/\.csv$/i.test(name)) return readCsv(text);
  if (/\.json$/i.test(name)) return readJson(JSON.parse(text));
  throw new Error('choisis un fichier .xlsx, .csv ou .json');
}

/* ---------- 2. Conversion en formulaire + réponses SamaCollect ---------- */

const TECHNICAL = /^(?:start|end|today|deviceid|device_id|subscriberid|simserial|phonenumber|username|audit|_id|_uuid|_index|_submission_time|_validation_status|_notes|_status|_submitted_by|__version__|_version_|_tags|_xform_id_string|_parent_.*|formhub\/uuid|meta\/.*)$/;
const ENUMERATOR = /(?:^|_)(?:nom_)?(?:enqu[eê]teu(?:r|se)|enumerator|enumerateur)(?:$|_)/i;
const PERSONAL = /(?:^|[_\s])(?:noms?|pr[eé]noms?|name|t[eé]l|t[eé]l[eé]phone|phone|mobile|whatsapp|e?mail|courriel|adresse|address|cni|nin|signature)(?:$|[_\s])/i;
const CONSENT = /consent/i;
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
const GPS = /^-?\d+(?:\.\d+)? -?\d+(?:\.\d+)?(?: -?\d+(?:\.\d+)?){2}$/;
const DAY = /^\d{4}-\d\d-\d\d$/;

const last = h => h.slice(h.lastIndexOf('/') + 1);
const parent = h => h.includes('/') ? h.slice(0, h.lastIndexOf('/')) : null;
const day = v => v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
const time = v => { if (v == null) return null; const t = v instanceof Date ? +v : Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(v) || DAY.test(v) ? v : String(v).replace(' ', 'T') + 'Z'); return Number.isFinite(t) ? t : null; };
const bin = v => v === 1 || v === true || /^(?:1|true)$/i.test(v) ? 1 : v === 0 || v === false || /^(?:0|false)$/i.test(v) ? 0 : null;
const human = s => { const t = s.replace(/_+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

/** Titre du questionnaire d'après le nom du fichier Kobo. */
export const titleFromFile = name => name.replace(/\.\w+$/, '')
  .replace(/[_ -]+\d{4}-\d\d-\d\d(?:[-_ ]\d\d){0,3}$/, '').replace(/[_ ]-[_ ](?:all_versions|latest_version|toutes_les_versions).*$/i, '')
  .replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || 'Enquête Kobo';

/** Devine le type d'une colonne simple d'après ses valeurs non vides. */
function guess(code, vals) {
  const s = vals.map(v => v instanceof Date ? v : String(v).trim());
  if (s.every(v => v instanceof Date || DAY.test(v))) return { type: 'date', conv: day };
  if (s.every(v => typeof v === 'string' && GPS.test(v))) return { type: 'gps', conv: v => { const [lat, lon, , acc] = String(v).trim().split(' ').map(Number); return { lat, lon, acc }; } };
  if (PERSONAL.test(code)) return { type: 'text', conv: v => v instanceof Date ? day(v) : String(v) };
  if (s.every(v => typeof v === 'string' && NUMBER.test(v))) return { type: 'number', conv: Number };
  const str = v => v instanceof Date ? day(v) : String(v).trim(), all = s.map(str), uniq = [...new Set(all)];
  if (uniq.every(v => /^(?:oui|non|yes|no)$/i.test(v))) return { type: 'yesno', conv: v => /^(?:oui|yes)$/i.test(str(v)) ? 'Oui' : 'Non' };
  const oneWord = uniq.every(v => /^[\p{L}\d_.’'-]+$/u.test(v));
  if (uniq.length <= 30 && ((oneWord && (uniq.length <= all.length / 2 || uniq.every(v => /^[a-z\d]*[_\d][a-z\d_]*$/.test(v)))) ||
    (uniq.length <= 12 && uniq.length <= all.length / 5 && uniq.every(v => v.length <= 60)))) return { type: 'single', conv: str, options: uniq.sort((a, b) => a.localeCompare(b, 'fr')) };
  // Choix multiples « bruts » (JSON) : codes séparés par des espaces, toujours les mêmes.
  if (all.every(v => /^[a-z\d_]+(?: [a-z\d_]+)*$/.test(v)) && all.some(v => v.includes(' '))) {
    const codes = all.flatMap(v => v.split(' ')), set = [...new Set(codes)];
    if (set.length <= 40 && codes.length >= 3 * set.length) return { type: 'multi', conv: v => str(v).split(' '), options: set };
  }
  return { type: all.some(v => v.length > 60) ? 'long' : 'text', conv: str };
}

/**
 * @param {any[][]} rows  première ligne = en-têtes Kobo
 * @param {{title?:string, skipRefusals?:boolean}} [opt]
 * @returns {{form:any, submissions:any[], report:any}}  submissions : sans id ni form_id
 */
export function convert(rows, opt = {}) {
  const head = (rows[0] || []).map(h => String(h ?? '').trim()), all = rows.slice(1);
  if (head.length < 2 || !all.length) throw new Error('aucune réponse dans ce fichier');
  if (!head.some(h => /^(?:_uuid|_id|_submission_time|_index)$/.test(h))) throw new Error('ce fichier ne ressemble pas à un export Kobo');
  const at = n => head.indexOf(n);

  // Refus de participer : écartés par défaut (on ne garde pas les données de qui a dit non).
  const cons = head.findIndex(h => CONSENT.test(last(h)) && !TECHNICAL.test(h));
  const refused = r => cons >= 0 && /^(?:non|no|refus\w*|0|false)$/i.test(String(r[cons] ?? ''));
  const refusals = all.filter(refused).length;
  const data = opt.skipRefusals === false ? all : all.filter(r => !refused(r));
  if (!data.length) throw new Error('aucune réponse avec consentement dans ce fichier');

  const codes = new Set(head.map(last)), skip = new Set(), report = { rows: all.length, refusals, empty: [], enumerator: null };
  head.forEach((h, i) => {
    const g = last(h).match(/^_(.+)_(?:latitude|longitude|altitude|precision)$/);
    if (!h || TECHNICAL.test(h) || (g && codes.has(g[1]))) skip.add(i);
  });
  const en = head.findIndex((h, i) => !skip.has(i) && ENUMERATOR.test(last(h)));
  if (en >= 0) { skip.add(en); report.enumerator = last(head[en]); }

  // Choix multiples éclatés par Kobo : « question/choix » avec seulement des 0 et des 1.
  const groups = new Map();
  head.forEach((h, i) => { const p = parent(h); if (p && !skip.has(i)) groups.set(p, [...(groups.get(p) || []), i]); });
  const multi = new Map();
  for (const [p, cols] of groups) {
    if (cols.length < 2 || head.some(h => cols.some(c => h.startsWith(head[c] + '/')))) continue;
    const ok = all.every(r => { const f = cols.filter(c => r[c] != null); return (!f.length || f.length === cols.length) && f.every(c => bin(r[c]) !== null); });
    if (ok && all.some(r => r[cols[0]] != null)) { multi.set(cols[0], { name: p, cols }); cols.slice(1).forEach(c => skip.add(c)); if (at(p) >= 0) skip.add(at(p)); }
  }

  const questions = [], fill = [], used = new Set();
  head.forEach((h, i) => {
    if (skip.has(i)) return;
    const m = multi.get(i), name = m ? m.name : h, base = last(name).slice(0, 27);
    const vals = data.map(r => r[i]).filter(v => v != null);
    if (!vals.length) { report.empty.push(base); return; }
    let code = base; for (let n = 2; used.has(code); n++) code = `${base}_${n}`; used.add(code);
    const id = 'k' + (questions.length + 1);
    const q = m ? { type: 'multi', options: m.cols.map(c => last(head[c])) } : guess(last(name), vals);
    fill.push(m ? r => r[i] == null ? null : m.cols.filter(c => bin(r[c]) === 1).map(c => last(head[c])) : r => r[i] == null ? null : q.conv(r[i]));
    questions.push({ id, code, label: human(last(name)), hint: '', type: q.type, required: false,
      personal: PERSONAL.test(last(name)) || ['text', 'long', 'gps'].includes(q.type), options: q.options || [], min: null, max: null, showIf: null });
  });
  if (!questions.length) throw new Error('aucune question reconnue');

  // Un fichier réenregistré (Excel, CSV) peut perdre les heures et ne garder que les jours :
  // dans ce cas on ne calcule ni durée ni horaire, pour ne pas créer de fausses alertes.
  const withHours = i => i >= 0 && data.some(r => { const t = time(r[i]); return t != null && t % 86400000 !== 0; }) ? i : -1;
  const s = withHours(at('start')), e = withHours(at('end')), sent = withHours(at('_submission_time'));
  const dayCol = [at('end'), at('start'), at('_submission_time'), at('today')].find(i => i >= 0 && data.some(r => time(r[i]) != null)) ?? -1;
  report.noHours = s < 0 || e < 0;
  const submissions = data.map(r => {
    const answers = {};
    questions.forEach((q, k) => { const v = fill[k](r); if (v != null) answers[q.id] = v; });
    const t0 = time(r[s]), t1 = time(r[e]), d = time(r[dayCol]),
      when = t1 ?? t0 ?? time(r[sent]) ?? (d != null ? d - d % 86400000 + 43200000 : null); // jour seul : midi
    answers._meta = t0 != null && t1 != null && t1 >= t0 ? { t: Math.round((t1 - t0) / 1000), src: 'kobo' } : { src: 'kobo' };
    return { answers, enumerator: en >= 0 && r[en] != null ? String(r[en]).slice(0, 100) : '', client_created_at: when != null ? new Date(when).toISOString() : null };
  });
  const form = { title: (opt.title || 'Enquête Kobo').slice(0, 200), description: 'Données importées depuis KoboToolbox.', questions, settings: { askEnumerator: en >= 0 } };
  return { form, submissions, report };
}
