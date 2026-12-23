// SamaCollect — bouton « Importer des réponses » dans « Mes formulaires » : export KoboToolbox ou tout tableau Excel / CSV.
// La lecture du fichier se fait sur l'appareil (voir kobo-core.js) ; rien n'est envoyé avant la confirmation.
import { readFile, convert, titleFromFile } from './kobo-core.js?v3';
import { escapeHtml, TYPE_LABELS } from './questions-core.js?v1';
const CFG = window.SAMA_CONFIG || {};
const { createClient } = CFG.supabaseUrl
  ? await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
  : await import('./demo.js');
const sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
const LOT = CFG.supabaseUrl ? 200 : 1; // le mode démo enregistre une réponse à la fois

function say(msg) {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 6000);
}
const pl = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const uuid = () => crypto.randomUUID();
const check = ({ error }) => { if (error) throw error; };

/** Crée le formulaire et ses réponses. En cas d'échec, tout est retiré : jamais d'import à moitié. */
async function save(form, submissions, progress) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('connecte-toi d’abord');
  form.author_name = session.user.user_metadata?.full_name || '';
  const { data, error } = await sb.from('forms').insert(form).select().single();
  if (error) throw error;
  try {
    // La base n'accepte des réponses que si le formulaire est « publié » : on l'ouvre le temps de l'import.
    check(await sb.from('forms').update({ status: 'published' }).eq('id', data.id));
    const rows = submissions.map(s => ({ id: uuid(), form_id: data.id, ...s }));
    for (let i = 0; i < rows.length; i += LOT) {
      const lot = rows.slice(i, i + LOT);
      check(await sb.from('submissions').insert(LOT === 1 ? lot[0] : lot));
      progress(Math.min(i + LOT, rows.length));
    }
    // Puis il redevient un brouillon : personne d'autre ne peut le voir ni y répondre.
    check(await sb.from('forms').update({ status: 'draft' }).eq('id', data.id));
  } catch (e) {
    const undo = await sb.from('forms').delete().eq('id', data.id);
    if (undo.error) throw new Error(`${e.message || e} — supprime le formulaire « ${form.title} » dans la liste, il est incomplet`);
    throw e;
  }
  return data.id;
}

function preview(rows, otherSheets, partial, title) {
  let res = convert(rows, { title });
  const d = document.createElement('dialog');
  d.className = 'card'; d.style.cssText = 'width:min(560px,94vw);max-height:88vh;overflow:auto;color:inherit';
  const { report, form } = res, persos = form.questions.filter(q => q.personal), types = {};
  form.questions.forEach(q => { types[q.type] = (types[q.type] || 0) + 1; });
  const esc = escapeHtml, notes = [];
  if (report.enumerator) notes.push(`La colonne « ${esc(report.enumerator)} » devient le nom de l’enquêteur.`);
  if (report.empty.length) notes.push(`${pl(report.empty.length, 'colonne')} sans aucune réponse, non ${report.empty.length > 1 ? 'reprises' : 'reprise'} : ${esc(report.empty.join(', '))}.`);
  if (report.noHours) notes.push('Ce fichier ne contient pas les heures de début et de fin : la durée des entretiens ne sera pas contrôlée. Pour l’avoir, utilise l’export Kobo d’origine.');
  if (otherSheets.length) notes.push(report.kobo ? `<b>Attention :</b> les groupes répétés ne sont pas repris (${esc(otherSheets.join(', '))}).` : `<b>Attention :</b> seule la première feuille est importée, pas : ${esc(otherSheets.join(', '))}.`);
  if (!report.kobo) {
    if (report.skippedTop) notes.push(`${pl(report.skippedTop, 'ligne')} au-dessus des titres de colonnes, non ${report.skippedTop > 1 ? 'reprises' : 'reprise'}.`);
    if (report.totals) notes.push(`${pl(report.totals, 'ligne')} de total, non ${report.totals > 1 ? 'reprises' : 'reprise'}.`);
    if (report.mixed.length) notes.push(`<b>À vérifier :</b> du texte se trouve dans des colonnes de nombres, gardées en texte ou en choix : ${esc(report.mixed.join(', '))}.`);
    notes.push(report.dateColumn ? `La date des réponses vient de la colonne « ${esc(report.dateColumn)} ».` : 'Aucune colonne de date reconnue : les réponses porteront la date d’aujourd’hui.');
  }
  if (partial) notes.push('<b>Attention :</b> ce fichier JSON ne contient qu’une partie des réponses (il y a une page suivante).');
  notes.push('Les intitulés viennent du fichier : tu peux les corriger ensuite avec « Modifier ».');
  d.innerHTML = `<h2>${report.kobo ? 'Importer depuis Kobo' : 'Importer un tableau'}</h2>
    ${report.kobo ? '' : '<p class="muted">Une ligne par réponse, une colonne par question. Vérifie que les nombres ci-dessous correspondent à ton fichier.</p>'}
    <label class="f" for="koT">Titre</label><input type="text" id="koT" maxlength="200" value="${esc(form.title)}">
    <p><b id="koN"></b> et <b>${pl(form.questions.length, 'question')}</b></p>
    <p class="muted">${Object.entries(types).map(([t, n]) => `${esc(TYPE_LABELS[t])} : ${n}`).join(' · ')}</p>
    ${report.refusals ? `<label style="display:flex;gap:8px;align-items:flex-start;margin:10px 0"><input type="checkbox" id="koR" checked><span>Ne pas importer ${report.refusals > 1 ? `les ${report.refusals} fiches` : 'la fiche'} sans consentement</span></label>` : ''}
    <p>${persos.length ? `<b>${pl(persos.length, 'question')} ${persos.length > 1 ? 'marquées « personnelles »' : 'marquée « personnelle »'}</b>, jamais ${persos.length > 1 ? 'publiées' : 'publiée'} en données ouvertes : ${esc(persos.map(q => q.code).join(', '))}.` : 'Aucune question personnelle reconnue.'} Vérifie cette liste avant de partager les données.</p>
    <ul class="muted" style="padding-left:18px">${notes.map(n => `<li>${n}</li>`).join('')}</ul>
    <div class="row end" style="margin-top:12px"><button id="koNo">Annuler</button><button class="p" id="koOk">Importer</button></div>`;
  const $ = s => d.querySelector(s), box = $('#koR');
  const show = () => { $('#koN').textContent = pl(res.submissions.length, 'réponse'); };
  if (box) box.onchange = () => { res = convert(rows, { title, skipRefusals: box.checked }); show(); };
  show();
  let busy = false;
  d.oncancel = e => { if (busy) e.preventDefault(); };
  d.onclose = () => d.remove();
  $('#koNo').onclick = () => d.close();
  $('#koOk').onclick = async () => {
    const ok = $('#koOk'), n = res.submissions.length;
    busy = true; ok.disabled = $('#koNo').disabled = true; if (box) box.disabled = true;
    try {
      const id = await save({ ...res.form, title: $('#koT').value.trim() || form.title }, res.submissions, k => { ok.textContent = `${k} / ${n}`; });
      d.close(); say(`${pl(n, 'réponse')} ${n > 1 ? 'importées' : 'importée'}`);
      location.hash = `#/resultats/${id}/qualite`;
    } catch (e) {
      busy = false; ok.disabled = $('#koNo').disabled = false; if (box) box.disabled = false; ok.textContent = 'Importer';
      say('Import impossible : ' + (e.message || e)); d.close();
    }
  };
  document.body.append(d); d.showModal();
}

function addButton() {
  if (location.hash !== '#/formulaires' || document.getElementById('impK')) return;
  const anchor = document.getElementById('impF') || document.getElementById('tplF') || document.getElementById('newF'); if (!anchor) return;
  const btn = document.createElement('button'); btn.id = 'impK'; btn.textContent = 'Importer des réponses';
  btn.title = 'Importer les réponses d’une enquête : export KoboToolbox, tableau Excel (.xlsx) ou CSV';
  const input = Object.assign(document.createElement('input'), { type: 'file', id: 'impKf', accept: '.xlsx,.xls,.csv,.json' });
  input.style.display = 'none';
  btn.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0]; input.value = ''; if (!file) return;
    btn.disabled = true;
    try {
      const { rows, otherSheets, partial } = await readFile(file.name, await file.arrayBuffer());
      preview(rows, otherSheets, partial, titleFromFile(file.name));
    } catch (e) { say('Import impossible : ' + (e.message || e)); }
    finally { btn.disabled = false; }
  };
  anchor.after(btn, input);
}
new MutationObserver(addButton).observe(document.getElementById('app'), { childList: true, subtree: true });
addEventListener('hashchange', addButton);
addButton();
