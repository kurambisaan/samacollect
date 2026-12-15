# Consignes pour GitHub Copilot — SamaCollect

## Communication
- Réponds toujours **en français**, simplement : la propriétaire du projet débute en programmation.
- Explique en quelques phrases ce que tu as changé et pourquoi, sans jargon inutile.

## Ce qu'est SamaCollect
- Application web statique (GitHub Pages) de collecte de données de recherche au Sénégal, avec une base Supabase.
- Fonctionne hors ligne grâce au service worker `sw.js`.
- Voir `README.md` pour le rôle de chaque fichier.

## Règles obligatoires
1. **Aucune IA dans l'application** : SamaCollect ne doit jamais appeler une IA ni un service externe d'IA. Le détecteur YAAKOBIND? fonctionne entièrement dans le navigateur, sans appel extérieur.
2. **Numéros de version** : à chaque modification d'un fichier chargé par le site (`app.js`, `import.js`, `extras.js`, `backup.js`, `styles.css`, etc.) :
   - augmente son numéro `?v…` dans `index.html` **et** dans la liste `PRECACHE` de `sw.js` (les deux doivent être identiques) ;
   - si un module en importe un autre (`from './fichier.js?v…'`), mets aussi ce numéro à jour ;
   - augmente le nom du cache `CACHE` dans `sw.js` (`samacollect-vN` → `samacollect-vN+1`).
3. **Ne modifie pas `config.js`** et ne mets **jamais** de clé secrète (`service_role`, mot de passe) dans le code.
4. **Sécurité des données** : ne change pas les règles RLS de `supabase/schema.sql` sans le signaler clairement. Les questions marquées « personnelles » ne doivent jamais apparaître dans les données ouvertes.
5. **Tests** : lance `node --test` avant de proposer une modification ; tous les tests doivent passer. Ajoute un test dans `tests/` quand tu ajoutes une fonction testable.
6. **Textes en français** : accorde les mots selon le nombre (1 question, 2 questions), sans « (s) ».
7. Propose toujours tes changements par une **pull request** ; ne pousse jamais directement sur `main`.
