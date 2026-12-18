// SamaCollect — règles des questions (sans navigateur, testables).
// Types de questions, choix possibles, codes automatiques, questions conditionnelles
// (« afficher si… ») et petites fonctions de texte.

/** Échappe le texte avant de l'insérer dans la page (protège contre l'injection de HTML). */
export const escapeHtml = e => String(e ?? "").replace(/[&<>"']/g, e => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  } [e]));

/** Identifiant court et aléatoire pour une nouvelle question. */
export const randomId = () => Math.random().toString(36).slice(2, 10);

/** Vrai si la réponse est vide (rien, texte vide ou liste vide). */
export const isEmpty = e => null == e || "" === e || Array.isArray(e) && !e.length;

/** Nom de fichier sans accents ni caractères spéciaux (50 caractères au plus). */
export const safeName = e => (e || "donnees").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "").slice(0, 50) || "donnees";

export const TYPE_LABELS = {
    text: "Texte court",
    long: "Texte long",
    number: "Nombre",
    single: "Choix unique",
    multi: "Choix multiples",
    yesno: "Oui / Non",
    rating: "Échelle 1 à 5",
    date: "Date",
    gps: "Position GPS",
    photo: "Photo"
  };

/** Types de questions marqués « Donnée personnelle » par défaut. */
export const PERSONAL_BY_DEFAULT = e => ["text", "long", "gps", "photo"].includes(e);

/** Types de questions qui ont une liste de choix à saisir. */
export const hasOptions = e => "single" === e || "multi" === e;

/** Types à choix fixes : la valeur d'une condition « afficher si… » se choisit dans une liste. */
export const FIXED_CHOICES = ["single", "yesno", "rating"];

export const CONDITION_LABELS = {
    eq: "est égal à",
    neq: "est différent de",
    gt: "est supérieur à",
    lt: "est inférieur à",
    answered: "a une réponse"
  };

/** Choix possibles d'une question (Oui/Non, échelle 1 à 5 ou liste saisie). */
export function choicesOf(e) {
  return "yesno" === e.type ? ["Oui", "Non"] : "rating" === e.type ? ["1", "2", "3", "4", "5"] : e.options || []
}

/** Prochain code libre : q1, q2… après le plus grand numéro déjà utilisé. */
export function nextCode(e) {
  let t = 0;
  return e.forEach(e => {
    const n = parseInt(String(e.code || "").replace(/\D/g, ""), 10);
    n > t && (t = n)
  }), "q" + (t + 1)
}

/** Nouvelle question vide, ajoutée après les questions existantes. */
export function newQuestion(e, t = "single") {
  return {
    id: randomId(),
    code: nextCode(e),
    label: "",
    hint: "",
    type: t,
    required: !1,
    personal: PERSONAL_BY_DEFAULT(t),
    options: [],
    min: null,
    max: null,
    showIf: null
  }
}

/** Faut-il afficher la question, d'après sa condition « afficher si… » et les réponses déjà données ? */
export function isVisible(e, t) {
  const n = e.showIf;
  if (!n || !n.q) return !0;
  const s = t[n.q];
  if ("answered" === n.op) return !isEmpty(s);
  if (isEmpty(s)) return !1;
  const a = Array.isArray(s) ? s.map(String).includes(String(n.value)) : String(s) === String(n.value);
  return "eq" === n.op ? a : "neq" === n.op ? !a : "gt" === n.op ? Number(s) > Number(n.value) : "lt" !== n.op || Number(s) < Number(n.value)
}
