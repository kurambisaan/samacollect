// SamaCollect — bouton « Tout sauvegarder » dans « Mes formulaires » :
// télécharge un fichier JSON avec tous tes formulaires et toutes leurs réponses.
import { makeBackup, backupFileName } from './backup-core.js?v1';
const CFG = window.SAMA_CONFIG || {};
const { createClient } = CFG.supabaseUrl
  ? await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
  : await import('./demo.js');
const sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);

function say(msg) {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 5000);
}

async function allSubmissions(formId) {
  const base = () => sb.from('submissions').select('*').eq('form_id', formId).order('created_at', { ascending: true });
  if (typeof base().range !== 'function') {            // mode démo
    const { data, error } = await base(); if (error) throw error; return data || [];
  }
  const out = [], P = 1000;
  for (let k = 0; ; k += P) {
    const { data, error } = await base().order('id', { ascending: true }).range(k, k + P - 1);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < P) return out;
  }
}

async function run(btn) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return say('Connecte-toi d’abord');
  if (!navigator.onLine) return say('Sauvegarde impossible hors ligne : reconnecte-toi au réseau');
  btn.disabled = true; const label = btn.textContent; btn.textContent = 'Sauvegarde…';
  try {
    const { data: forms, error } = await sb.from('forms').select('*').eq('owner', session.user.id).order('updated_at', { ascending: false });
    if (error) throw error;
    const subs = {};
    for (const f of forms || []) subs[f.id] = await allSubmissions(f.id);
    const backup = makeBackup(forms, subs, session.user.email || '');
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: backupFileName() });
    document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
    const pl = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
    say(`Sauvegarde téléchargée : ${pl(backup.totals.forms, 'formulaire')}, ${pl(backup.totals.submissions, 'réponse')}`);
  } catch (e) {
    say('Sauvegarde impossible : ' + (e.message || e));
  } finally {
    btn.disabled = false; btn.textContent = label;
  }
}

function addButton() {
  if (location.hash !== '#/formulaires' || document.getElementById('bakF')) return;
  const anchor = document.getElementById('impF') || document.getElementById('newF'); if (!anchor) return;
  const btn = document.createElement('button'); btn.id = 'bakF'; btn.textContent = 'Tout sauvegarder';
  btn.title = 'Télécharger tous tes formulaires et toutes les réponses (fichier .json)';
  btn.onclick = () => run(btn);
  (anchor.id === 'impF' ? anchor.nextElementSibling || anchor : anchor).after(btn);
}
new MutationObserver(addButton).observe(document.getElementById('app'), { childList: true, subtree: true });
addEventListener('hashchange', addButton);
addButton();
