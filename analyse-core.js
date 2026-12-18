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

export const AI_PHRASES = ["il est important de noter", "il convient de noter", "il est essentiel", "en conclusion", "en somme", "en résumé", "en définitive", "joue un rôle crucial", "joue un rôle clé", "rôle essentiel", "un enjeu majeur", "force est de constater", "dans un monde", "à l’ère", "à l'ère", "par ailleurs", "en outre", "de plus,", "tout d’abord", "tout d'abord", "ainsi,", "néanmoins", "il est crucial", "permet de favoriser", "contribue à", "furthermore", "moreover", "in conclusion", "it is important to note", "plays a crucial role", "delve", "additionally", "overall,", "in summary"],
  WORD = /[\p{L}’'-]+/gu;

export function detectStyle(e) {
  const t = String(e || "").trim(),
    n = t.toLowerCase(),
    s = n.match(WORD) || [],
    a = t.split(/(?<=[.!?…])\s+/).filter(e => (e.match(WORD) || []).length > 0),
    i = a.map(e => (e.match(WORD) || []).length),
    r = i.reduce((e, t) => e + t, 0) / (i.length || 1),
    o = i.length >= 3 ? Math.sqrt(i.reduce((e, t) => e + (t - r) ** 2, 0) / i.length) / (r || 1) : null,
    l = AI_PHRASES.filter(e => n.includes(e)),
    c = s.length ? new Set(s).size / s.length : 0,
    d = [];
  let u = 0;
  const p = (e, t) => {
    u += e, d.push(t)
  };
  return s.length >= 30 && (l.length && p(Math.min(36, 12 * l.length), `connecteurs et formules types : ${l.slice(0,4).join(", ")}`), null !== o && o < .35 && p(18, "phrases de longueur très régulière"), r > 22 && p(10, "phrases longues et denses"), /[—–]/.test(t) && p(8, "tirets longs"), /^\s*([-•*]|\d+[.)])\s/m.test(t) && p(10, "mise en forme en liste"), /^[A-ZÀ-Ý«"]/.test(t) && /[.!?…»"]$/.test(t) && !/\s[,.;:!?](?!\s)|[a-zà-ÿ]\.[a-zà-ÿ]/.test(t) && p(8, "typographie impeccable"), s.length >= 80 && c > .62 && p(10, "vocabulaire très varié")), {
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
