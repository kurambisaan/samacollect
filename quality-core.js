// SamaCollect — contrôle qualité des fiches (sans navigateur, testable).
// Chaque fiche part de 100 points ; chaque signal retire des points :
// doublon, saisie trop rapide, texte collé, style automatique, texte repris d'une autre fiche,
// notes identiques, valeur atypique, non-réponses, horaire inhabituel, GPS imprécis ou répété.
// Niveau : « ok » (80 et plus), « check » (55 à 79), « bad » (moins de 55).
import { stats as K, outlierTest as le, trigrams as ie, jaccard as re, distanceMeters as oe, detectStyle as ae } from './analyse-core.js?v2';
import { isEmpty as h, isVisible as E } from './questions-core.js?v1';

const c = e => Number(e).toLocaleString("fr-FR", {
  maximumFractionDigits: 2
});

/**
 * @param {any[]} e  questions du formulaire
 * @param {any[]} t  réponses (fiches)
 * @returns {{s:any, score:number, flags:{pts:number,label:string,detail:string}[], level:"ok"|"check"|"bad"}[]}
 */
export function scoreFiches(e, t) {
  const n = e.filter(e => "text" === e.type || "long" === e.type),
    s = e.filter(e => "number" === e.type),
    a = e.filter(e => "rating" === e.type),
    i = e.filter(e => "gps" === e.type),
    r = t.map(e => e.answers?._meta?.t).filter(Number.isFinite),
    o = r.length >= 3 ? K(r).med : null,
    l = Object.fromEntries(s.map(e => [e.id, le(t.map(t => t.answers?.[e.id]).filter(e => "number" == typeof e))])),
    d = t.map(e => Object.fromEntries(n.map(t => {
      const n = e.answers?.[t.id];
      return [t.id, "string" == typeof n && n.split(/\s+/).length >= 20 ? ie(n) : null]
    }))),
    u = t.map(t => JSON.stringify(e.filter(e => "photo" !== e.type && "gps" !== e.type).map(e => t.answers?.[e.id] ?? null)));
  return t.map((r, p) => {
    const m = r.answers || {},
      v = m._meta || {},
      g = [],
      f = (e, t, n) => g.push({
        pts: e,
        label: t,
        detail: n
      });
    u.some((e, t) => t !== p && e === u[p]) && f(35, "Doublon", "toutes les réponses sont identiques à une autre fiche");
    const b = e.filter(e => !h(m[e.id])).length;
    if (Number.isFinite(v.t) && b >= 3 && (o && v.t < .3 * o || v.t < 2 * b) && f(25, "Saisie trop rapide", `${v.t} s pour ${b} réponses${o?` (médiane : ${Math.round(o)} s)`:""}`), n.forEach(e => {
        const n = m[e.id];
        if ("string" != typeof n) return;
        const s = v.q?.[e.id];
        s && n.length >= 40 && s.p >= .6 * n.length ? f(30, "Texte collé", `${e.code} : ${s.p} caractères collés, ${s.k} frappes`) : s && n.length >= 80 && s.k < .3 * n.length && f(20, "Saisie sans frappe", `${e.code} : ${s.k} frappes pour ${n.length} caractères`);
        const a = ae(n);
        if (a.score >= 45 && f(Math.round(a.score / 3), "Style rédactionnel automatique", `${e.code} : ${a.signals.join(" ; ")}`), d[p][e.id])
          for (let n = 0; n < t.length; n++) {
            if (n === p || !d[n][e.id]) continue;
            const t = re(d[p][e.id], d[n][e.id]);
            if (t >= .5) {
              f(25, "Texte repris d’une autre fiche", `${e.code} : ${Math.round(100*t)} % de formulation commune`);
              break
            }
          }
      }), a.length >= 3) {
      const e = a.map(e => m[e.id]).filter(e => null != e);
      e.length >= 3 && 1 === new Set(e).size && f(15, "Notes identiques partout", `note ${e[0]} sur ${e.length} échelles`)
    }
    s.forEach(e => {
      const t = m[e.id];
      "number" == typeof t && l[e.id](t) && f(10, "Valeur atypique", `${e.code} = ${c(t)}`)
    });
    const y = e.filter(e => E(e, m) && "photo" !== e.type && "gps" !== e.type);
    if (y.length >= 5) {
      const e = y.filter(e => h(m[e.id])).length / y.length;
      e > .5 && f(15, "Nombreuses non-réponses", `${Math.round(100*e)} % des questions sans réponse`)
    }
    const $ = new Date(r.client_created_at || r.created_at).getHours();
    $ < 5 && f(10, "Horaire inhabituel", `saisie à ${$} h`), i.forEach(e => {
      const n = m[e.id];
      if ("number" != typeof n?.lat) return;
      n.acc > 100 && f(10, "Position GPS imprécise", `± ${n.acc} m`);
      const s = t.filter((t, s) => s !== p && (t.enumerator || "") === (r.enumerator || "") && "number" == typeof t.answers?.[e.id]?.lat && oe(n, t.answers[e.id]) < 10).length;
      s >= 2 && f(20, "Position répétée", `${s+1} fiches du même enquêteur au même endroit`)
    });
    const x = Math.max(0, 100 - g.reduce((e, t) => e + t.pts, 0));
    return {
      s: r,
      score: x,
      flags: g,
      level: x >= 80 ? "ok" : x >= 55 ? "check" : "bad"
    }
  })
}
