// SamaCollect — fichiers d'export (sans navigateur, testables).
// CSV pour Excel en français (point-virgule, virgule décimale, BOM UTF-8),
// dictionnaire des variables, JSON et GeoJSON (cartes).
import { TYPE_LABELS, CONDITION_LABELS, choicesOf } from './questions-core.js?v1';

/** Réponse affichée en texte simple (listes, positions GPS…). */
export const displayValue = e => Array.isArray(e) ? e.join(", ") : null == e ? "" : "object" == typeof e && "lat" in e ? `${e.lat}, ${e.lon}` : String(e),
  photoPath = e => "string" == typeof e && e.startsWith("photo:") ? e.slice(6) : "";


/** Tableau des réponses en CSV : une ligne par réponse, une colonne par question (3 pour le GPS). */
export function toCsv(e, t, {
  useCodes: n,
  withEnum: s
}) {
  const a = e => (e = String(e ?? ""), /[";\n\r]/.test(e) ? '"' + e.replace(/"/g, '""') + '"' : e),
    i = {
      lat: "latitude",
      lon: "longitude",
      acc: "précision m"
    },
    r = e.flatMap(e => "gps" === e.type ? ["lat", "lon", "acc"].map(t => [t, e]) : [
      [null, e]
    ]);
  return "\ufeff" + [
    ["id", "date", ...s ? ["enqueteur"] : [], ...r.map(([e, t]) => e ? n ? `${t.code}_${e}` : `${t.label} (${i[e]})` : n ? t.code : t.label)], ...t.map(e => [e.id, new Date(e.client_created_at || e.created_at).toISOString(), ...s ? [e.enumerator || ""] : [], ...r.map(([t, n]) => {
      const s = e.answers?.[n.id];
      return t ? s && null != s[t] ? String(s[t]).replace(".", ",") : "" : Array.isArray(s) ? s.join(" | ") : "number" == typeof s ? String(s).replace(".", ",") : photoPath(s) || (s ?? "")
    })])
  ].map(e => e.map(a).join(";")).join("\r\n")
}

/** Dictionnaire des variables : code, intitulé, type, modalités, condition d'affichage. */
export function dictionaryCsv(e) {
  const t = e => (e = String(e ?? ""), /[";\n\r]/.test(e) ? '"' + e.replace(/"/g, '""') + '"' : e);
  return "\ufeff" + [
    ["code", "intitule", "type", "modalites", "obligatoire", "condition_affichage"], ...e.map(t => {
      const n = e.find(e => e.id === t.showIf?.q);
      return [t.code, t.label, TYPE_LABELS[t.type], choicesOf(t).join(" | "), t.required ? "oui" : "non", n ? `${n.code} ${CONDITION_LABELS[t.showIf.op]}${"answered"===t.showIf.op?"":" "+t.showIf.value}` : ""]
    })
  ].map(e => e.map(t).join(";")).join("\r\n")
}

/** Réponses en JSON, avec les codes des questions comme clés. */
export function toJson(e, t) {
  return JSON.stringify(t.map(t => {
    const n = {
      id: t.id,
      date: t.client_created_at || t.created_at
    };
    return e.forEach(e => n[e.code] = t.answers?.[e.id] ?? null), n
  }), null, 2)
}

/** Réponses géolocalisées en GeoJSON (première question GPS), sans les photos. */
export function toGeoJson(e, t) {
  const n = e.find(e => "gps" === e.type);
  return JSON.stringify({
    type: "FeatureCollection",
    features: t.filter(e => "number" == typeof e.answers?.[n.id]?.lat).map(t => {
      const s = t.answers[n.id],
        a = {
          id: t.id,
          date: t.client_created_at || t.created_at,
          precision_m: s.acc
        };
      return e.forEach(e => {
        if ("gps" !== e.type && "photo" !== e.type) {
          const n = t.answers?.[e.id];
          a[e.code] = Array.isArray(n) ? n.join(" | ") : n ?? null
        }
      }), {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [s.lon, s.lat]
        },
        properties: a
      }
    })
  }, null, 1)
}
