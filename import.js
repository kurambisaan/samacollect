// SamaCollect — import d'un formulaire au format JSON (bouton « Importer » dans « Mes formulaires »)
import { clean } from './import-rules.js?v1';
const CFG = window.SAMA_CONFIG || {};
const { createClient } = CFG.supabaseUrl
  ? await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
  : await import('./demo.js');
const sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);

function say(msg) {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 4000);
}
function addButton() {
  if (location.hash !== '#/formulaires' || document.getElementById('impF')) return;
  const anchor = document.getElementById('tplF') || document.getElementById('newF'); if (!anchor) return;
  const btn = document.createElement('button'); btn.id = 'impF'; btn.textContent = 'Importer';
  btn.title = 'Importer un formulaire SamaCollect (.json)';
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  input.style.display = 'none';
  btn.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0]; input.value = ''; if (!file) return;
    try {
      const row = clean(JSON.parse(await file.text()));
      const { data: { session } } = await sb.auth.getSession();
      if (!session) throw new Error('connecte-toi d’abord');
      if (!row.author_name) row.author_name = session.user.user_metadata?.full_name || '';
      btn.disabled = true;
      const { data, error } = await sb.from('forms').insert(row).select().single();
      if (error) throw error;
      say(`« ${row.title} » importé : ${row.questions.length} question${row.questions.length > 1 ? 's' : ''}`);
      location.hash = '#/editer/' + data.id;
    } catch (e) { say('Import impossible : ' + (e.message || e)); }
    finally { btn.disabled = false; }
  };
  anchor.after(btn, input);
}
new MutationObserver(addButton).observe(document.getElementById('app'), { childList: true, subtree: true });
addEventListener('hashchange', addButton);
addButton();
