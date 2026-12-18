// SamaCollect — calculs d'analyse (sans navigateur, testables).
// Statistiques descriptives, valeurs aberrantes, contrôle qualité des fiches
// (textes copiés, distances GPS) et détecteur de style YAAKOBIND?.
// Tout se calcule sur l'appareil : aucun appel à une IA ni à un service extérieur.

export function stats(e) {
  const t = e.slice().sort((e, t) => e - t),
    n = t.length,
    s = t.reduce((e, t) => e + t, 0),
    a = s / n,
    i = e => {
      const s = (n - 1) * e,
        a = Math.floor(s),
        i = Math.ceil(s);
      return t[a] + (t[i] - t[a]) * (s - a)
    },
    r = n > 1 ? Math.sqrt(t.reduce((e, t) => e + (t - a) ** 2, 0) / (n - 1)) : 0;
  return {
    n: n,
    sum: s,
    mean: a,
    sd: r,
    min: t[0],
    max: t[n - 1],
    med: i(.5),
    q1: i(.25),
    q3: i(.75),
    a: t
  }
}

// Formules typiques des textes générés par IA : elles pèsent lourd.
export const AI_PHRASES = ["il est important de noter", "il convient de noter", "il est essentiel de", "il est crucial de", "joue un rôle crucial", "joue un rôle clé", "joue un rôle essentiel", "joue un rôle central", "un rôle essentiel", "un enjeu majeur", "dans un monde en constante évolution", "à l'ère du numérique", "permet de favoriser", "s'avère essentiel", "s'avère essentielle", "s'avère crucial", "une approche intégrée", "une approche holistique", "it is important to note", "plays a crucial role", "plays a key role", "delve", "in today's fast-paced world", "a testament to"],
  // Connecteurs enseignés à l'école pour la dissertation : très courants chez les élèves,
  // ils ne prouvent rien et pèsent très peu.
  SCHOOL_CONNECTORS = ["tout d'abord", "par ailleurs", "en outre", "de plus,", "ainsi,", "néanmoins", "en conclusion", "en somme", "en résumé", "en définitive", "force est de constater", "furthermore", "moreover", "additionally", "in conclusion", "overall,", "in summary"],
  WORD = /[\p{L}’'-]+/gu,
  // Vocabulaire que les IA emploient beaucoup plus que les rapports humains (corpus SamaCollect, déc. 2026) :
  // 3,9 occurrences pour 100 mots dans les textes IA contre 0,8 dans les textes humains.
  AI_VOCAB = new RegExp("(?<![\\p{L}])(?:notamment|enjeux?|dynamiques?|leviers?|favoris\\p{L}*|renforc\\p{L}*|pertinent\\p{L}*|significati\\p{L}*|durables?|inclusi\\p{L}*|parties prenantes|essentiel\\p{L}*|crucia\\p{L}*|met\\p{L}* en (?:lumière|évidence|exergue)|s'inscri\\p{L}*|articul\\p{L}*|approche|accompagn\\p{L}*|optimis\\p{L}*|garanti\\p{L}*|mobilis\\p{L}*|valoris\\p{L}*|synergie|considérabl\\p{L}*|notabl\\p{L}*|déterminant\\p{L}*|constitue\\p{L}*|contribu\\p{L}*|illustr\\p{L}*|soulign\\p{L}*|appréhender|éclairage|ambitionne|à l'instar|au regard|particulièrement|pleinement|davantage|majeur\\p{L}*|fondamenta\\p{L}*|indispensable\\p{L}*)(?![\\p{L}])", "gu");

// Traces laissées par un copier-coller depuis un assistant IA (ChatGPT, Copilot, Gemini, Google mode IA…).
// Un humain ne les écrit pas : ce signal est très fiable quand il apparaît.
export const PASTE_TRACES = [
  [/google\.com\/goto\?url=/i, "lien de redirection Google (mode IA)"],
  [/utm_source=(?:chatgpt|openai|copilot|perplexity|gemini)/i, "lien marqué par un assistant IA"],
  [/oaicite|contentReference\[|【\d+[†:]/, "balise de citation d'un assistant IA"],
  // Renvois numérotés sous forme de liens Markdown, comme dans les réponses des assistants (pas les [1, 2] d'un mémoire).
  [/\[\[\d+\]\(https?:\/\/[^)]+\)(?:,\s*\[\d+\]\(https?:\/\/[^)]+\))*\]/, "renvois numérotés vers des sources en ligne"],
  [/(?:^|\n)\s*(?:si (?:tu veux|vous voulez)|souhaites?-tu|souhaitez-vous que je|veux-tu que je|voulez-vous que je)[^\n]{0,120}(?:dis-moi|dites-moi|je peux (?:aussi|te|vous)|approfondir|creuser)/i, "offre d'aide finale typique d'un assistant"],
  [/en tant qu'(?:ia|intelligence artificielle|assistant(?:e)? (?:virtuel|ia))|excellente question\s*!/i, "formule typique d'un assistant"],
];

// Cherche des expressions entières : « en somme » ne doit pas être trouvé dans « nous en sommes ».
const findPhrases = (text, list) => list.filter(ph => {
  const esc = ph.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\d])${esc}(?![\\p{L}\\d])`, "u").test(text)
});

export function detectStyle(e) {
  const t = String(e || "").trim(),
    n = t.toLowerCase().replace(/’/g, "'"),
    s = n.match(WORD) || [],
    a = t.split(/(?<=[.!?…])\s+/).filter(e => (e.match(WORD) || []).length > 0),
    i = a.map(e => (e.match(WORD) || []).length),
    r = i.reduce((e, t) => e + t, 0) / (i.length || 1),
    // Régularité des phrases : jugée seulement à partir de 5 phrases.
    o = i.length >= 5 ? Math.sqrt(i.reduce((e, t) => e + (t - r) ** 2, 0) / i.length) / (r || 1) : null,
    l = findPhrases(n, AI_PHRASES),
    sc = findPhrases(n, SCHOOL_CONNECTORS),
    traces = PASTE_TRACES.filter(([re]) => re.test(t)).map(([, l]) => l),
    vocab = (n.match(AI_VOCAB) || []).length,
    dens = s.length ? 100 * vocab / s.length : 0,
    c = s.length ? new Set(s).size / s.length : 0,
    d = [];
  let u = 0;
  const p = (e, t) => {
    u += e, d.push(t)
  };
  return s.length >= 30 && (traces.length && p(Math.min(70, 40 + 15 * (traces.length - 1)), `traces de copier-coller depuis un assistant IA : ${traces.join(", ")}`), l.length && p(Math.min(45, 15 * l.length), `formules typiques des textes générés : ${l.slice(0,4).join(", ")}`), sc.length && p(Math.min(6, 2 * sc.length), `connecteurs scolaires (peu significatif seul) : ${sc.slice(0,4).join(", ")}`), null !== o && o < .25 && p(12, "phrases de longueur très régulière"), dens >= 2.5 && p(dens >= 5 ? 30 : dens >= 3.5 ? 20 : 12, `vocabulaire fréquent chez les IA (${dens.toFixed(1).replace(".", ",")} pour 100 mots)`), /—/.test(t) && p(8, "tirets cadratins (—)"), /^\s*([-•*]|\d+[.)])\s/m.test(t) && p(10, "mise en forme en liste"), /^[A-ZÀ-Ý«"]/.test(t) && /[.!?…»"]$/.test(t) && !/\s[,.](?!\s)|[a-zà-ÿ]\.[a-zà-ÿ]/.test(t) && p(5, "typographie impeccable"), s.length >= 80 && c > .62 && p(10, "vocabulaire très varié")), {
    score: Math.min(100, u),
    signals: d,
    words: s.length,
    sentences: a.length,
    mean: r,
    ttr: c
  }
}
export const trigrams = e => {
    const t = String(e).toLowerCase().match(/[\p{L}\d]+/gu) || [],
      n = new Set;
    for (let e = 0; e + 2 < t.length; e++) n.add(t[e] + " " + t[e + 1] + " " + t[e + 2]);
    return n
  },
  jaccard = (e, t) => {
    if (!e.size || !t.size) return 0;
    let n = 0;
    for (const s of e) t.has(s) && n++;
    return n / (e.size + t.size - n)
  },
  distanceMeters = (e, t) => {
    const n = Math.PI / 180,
      s = (t.lat - e.lat) * n,
      a = (t.lon - e.lon) * n,
      i = Math.sin(s / 2) ** 2 + Math.cos(e.lat * n) * Math.cos(t.lat * n) * Math.sin(a / 2) ** 2;
    return 12742e3 * Math.asin(Math.sqrt(i))
  };

export function outlierTest(e) {
  if (e.length < 6) return () => !1;
  const t = stats(e).med,
    n = stats(e.map(e => Math.abs(e - t))).med;
  return e => n > 0 && Math.abs(.6745 * (e - t) / n) > 3.5
}
