# SamaCollect

**SamaCollect** est une application web gratuite pour **créer des questionnaires, collecter des données sur le terrain (même hors ligne), les analyser et les partager**. Elle est pensée d'abord pour les chercheurs, étudiants et organisations au Sénégal, où les données de terrain manquent souvent.

🌐 Site : **https://kurambisaan.github.io/samacollect/**

L'application fonctionne dans un navigateur, sur ordinateur ou sur téléphone. Elle peut s'installer sur le téléphone comme une application (PWA).

---

## Fonctionnalités

- **Créer des questionnaires** : questions conditionnelles (une question n'apparaît que selon une réponse précédente), contrôles de cohérence, codes de variables.
- **Types de questions** : texte court ou long, nombre, choix unique ou multiple, oui/non, note, date, position GPS, photo.
- **Collecter hors ligne** : les réponses, photos comprises, restent sur l'appareil et sont envoyées automatiquement au retour du réseau.
- **Partager** un questionnaire par lien, par WhatsApp ou par QR code. Les répondants n'ont pas besoin de créer de compte.
- **Analyser** les réponses immédiatement, contrôler la qualité des fiches et **exporter en CSV** (pour R, SPSS ou Excel).
- **Importer** un questionnaire au format JSON (bouton « Importer » dans « Mes formulaires »).
- **Importer des réponses déjà collectées** : un export KoboToolbox (Excel, CSV, JSON) ou n'importe quel tableau Excel ou CSV, avec une ligne par réponse et une colonne par question (bouton « Importer des réponses »). Les fiches sans consentement sont écartées, et rien n'est envoyé avant la confirmation.
- **Tout sauvegarder** : un seul fichier JSON avec tous ses formulaires et toutes leurs réponses, à garder sur son ordinateur (les photos ne sont pas incluses).
- **Publier des données ouvertes** sous licence CC BY 4.0, **sans les données personnelles** (les questions marquées « personnelles » sont retirées automatiquement).
- **YAAKOBIND?** : un détecteur de style automatique, qui fonctionne entièrement dans le navigateur.
- **Modèle prêt à l'emploi** : questionnaire de contrôle interne des marchés publics.

> SamaCollect ne fait **aucun appel** à un service d'intelligence artificielle.

---

## Contenu du dépôt

| Fichier | Rôle |
|---|---|
| `index.html` | La page unique de l'application |
| `app.js` | L'application principale |
| `extras.js` | Confidentialité, administration, détecteur YAAKOBIND? |
| `import.js` | Bouton « Importer » (questionnaires au format JSON) |
| `import-rules.js` | Règles de validation d'un questionnaire importé |
| `kobo-import.js` | Bouton « Importer des réponses » et écran de vérification |
| `kobo-core.js` | Lecture des exports KoboToolbox et des tableaux Excel ou CSV |
| `backup.js`, `backup-core.js` | Bouton « Tout sauvegarder » |
| `demo.js` | Mode démonstration : base de données simulée dans le navigateur |
| `config.js` | Adresse et clé publique de la base Supabase |
| `supabase/schema.sql` | Tables, règles de sécurité RLS et fonctions de la base |
| `modeles/` | Questionnaires modèles prêts à importer |
| `.github/agents/assistant-enquete.agent.md` | Agent Copilot « Assistant enquête » |
| `tests/` | Tests automatiques |
| `.github/workflows/tests.yml` | Lance les tests sur GitHub à chaque modification |
| `sw.js` | Service worker : fonctionnement hors ligne |
| `styles.css` | Mise en forme |
| `manifest.webmanifest`, `icon*.png`, `icon.svg` | Installation sur téléphone (PWA) |
| `modele-controle-interne-marches-publics.json` | Modèle de questionnaire prêt à importer |

---

## Installer et lancer SamaCollect sur son ordinateur

SamaCollect est un site « statique » : il n'y a rien à compiler ni à installer, à part un petit serveur pour tester.

### 1. Récupérer le code

Sur la page GitHub du dépôt, cliquez sur le bouton vert **Code**, puis :

- soit **Download ZIP**, puis décompressez le dossier ;
- soit, avec Git :

```bash
git clone https://github.com/kurambisaan/samacollect.git
cd samacollect
```

### 2. Lancer un petit serveur local

Ouvrir `index.html` par un double-clic ne suffit pas : le fonctionnement hors ligne et certains modules ont besoin d'un serveur. Le plus simple, si Python est installé :

```bash
python -m http.server 8000
```

Puis ouvrez votre navigateur à l'adresse **http://localhost:8000**.

*Autre option : l'extension « Live Server » de Visual Studio Code.*

### 3. Mettre en ligne

Le site est publié avec **GitHub Pages** (dans le dépôt : **Settings → Pages → Branch : main**). Chaque modification envoyée sur la branche `main` est mise en ligne automatiquement en quelques minutes.

> 💡 Après une modification de `app.js`, `styles.css`, etc., pensez à changer le numéro de version (`?v7` → `?v8`…) **à la fois** dans `index.html` et dans la liste `PRECACHE` de `sw.js`, ainsi que le nom `CACHE` de `sw.js`. Sinon, les téléphones garderont l'ancienne version en mémoire.

---

## Le rôle de Supabase

**Supabase** est le service en ligne qui sert de **base de données** à SamaCollect. Il gère :

- les **comptes** des chercheurs (inscription, connexion) ;
- les **questionnaires** et les **réponses** envoyées par tous les enquêteurs ;
- le **stockage des photos**.

La base est hébergée à **Francfort** (Union européenne).

### Configuration

Tout se trouve dans le fichier **`config.js`** :

```js
window.SAMA_CONFIG = {
  supabaseUrl: 'https://VOTRE-PROJET.supabase.co',
  supabaseAnonKey: 'sb_publishable_...',
};
```

Pour utiliser votre propre projet Supabase :

1. Créez un compte gratuit sur [supabase.com](https://supabase.com) et un nouveau projet.
2. Dans **Project Settings → API**, copiez l'**URL du projet** et la clé **publishable** (publique).
3. Collez-les dans `config.js`.
4. Dans **SQL Editor → New query**, collez le contenu de `supabase/schema.sql` et cliquez sur **Run**. Cela crée les tables, les règles de sécurité **RLS** (*Row Level Security*), le stockage des photos et les fonctions utilisées par l'application.
5. Pour accéder au tableau de bord administrateur, ajoutez votre compte dans la table `admins` (la commande est indiquée dans `schema.sql`).

**À propos de la clé :** la clé *publishable* est **publique par conception**, elle peut donc apparaître dans le code. La protection des données repose sur les **règles RLS** de la base : chaque chercheur ne voit que ses propres questionnaires et réponses.

> ⚠️ Ne mettez **jamais** la clé secrète (`service_role` / *secret key*) dans ce dépôt.

---

## Mode démonstration (sans données réelles)

SamaCollect possède un **mode démo intégré** (`demo.js`). Il remplace Supabase par une base simulée, enregistrée uniquement dans le navigateur. Aucune donnée n'est envoyée sur Internet.

**Pour l'activer**, laissez les deux valeurs vides dans `config.js` :

```js
window.SAMA_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
};
```

L'application bascule alors automatiquement en mode démo. Vous pouvez :

- créer un compte fictif (il n'existe que dans votre navigateur) ;
- importer le modèle `modele-controle-interne-marches-publics.json` ;
- remplir quelques réponses inventées, tester l'analyse et l'export CSV.

**Limites du mode démo :** pas de réinitialisation de mot de passe, et la mémoire du navigateur est limitée (attention aux nombreuses photos).

**Pour tout effacer** : videz les données du site dans le navigateur (Paramètres → Confidentialité → Données des sites).

C'est le mode idéal pour les **formations** et les **présentations**.

---

## Créer un questionnaire avec l'Assistant enquête

Le dépôt contient un agent GitHub Copilot, **assistant-enquete**. Sur https://github.com/copilot/agents, choisissez le dépôt `samacollect`, puis l'agent **assistant-enquete** dans la liste, et décrivez votre enquête. L'agent rédige le questionnaire dans `modeles/`, le vérifie avec les tests et ouvre une pull request. Il ne fait que préparer des fichiers : l'application elle-même n'utilise aucune IA.

---

## Tests automatiques

Les tests vérifient que :

- l'import de questionnaires JSON accepte les bons fichiers et refuse les mauvais (types inconnus, identifiants en double…) ;
- l'import KoboToolbox et l'import de tableaux reconnaissent les types de questions, les choix multiples et les données personnelles ;
- le modèle « marchés publics » fourni s'importe sans erreur ;
- le fonctionnement hors ligne (`sw.js`) met bien en cache les bonnes versions des fichiers.

**Sur GitHub**, ils se lancent tout seuls à chaque modification : onglet **Actions** du dépôt (✓ vert = tout va bien, ✗ rouge = un problème à corriger).

**Sur son ordinateur** (Node.js 20 ou plus) :

```bash
node --test
```

---

## Confidentialité

SamaCollect peut collecter des données personnelles (réponses, photos, position GPS). Les responsables d'enquête doivent :

- informer les personnes interrogées et obtenir leur consentement ;
- ne collecter que les données nécessaires ;
- marquer comme « personnelles » les questions sensibles, pour qu'elles soient exclues des données ouvertes ;
- respecter la loi sénégalaise sur la protection des données personnelles (CDP).

---

## Prochaines étapes du projet

- [ ] Découper `app.js` en petits modules
- [x] Tests automatiques de l'import JSON et du cache hors ligne
- [ ] Tests de la synchronisation hors ligne et des règles de questionnaire
- [x] Bouton « Tout sauvegarder » pour chaque chercheur
- [ ] Sauvegarde automatique de toute la base (offre payante Supabase ou export programmé)

---

## Licence

Les données ouvertes publiées avec SamaCollect sont diffusées sous licence **[Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/deed.fr)** : chacun peut les réutiliser, à condition de citer la source.

---

## Contact

Conçu par **Ndeye Coura Ndiaye (Ku)**, Thiès, Sénégal.
📧 kurambisaan@gmail.com
