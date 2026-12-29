# Alerte Panier (ex-LotCheck) — règles de travail pour Claude

**Nom affiché : « Alerte Panier »** depuis la 1.20.0 (demande de l'utilisateur du 21/12/2026), dans tout texte visible (écrans, notifications, widgets, fichier `AlertePanier-<version>.apk`), avec l'élision « d'Alerte Panier ». **Ne pas renommer les noms techniques** : identifiant Android `io.github.sairus95.lotcheck`, plugins `LotCheck*`, liens `lotcheck://`, cache `lotcheck-v…`, clés locales `lotcheck-…` ; ils gardent la mise à jour par-dessus et les données. Vérifié par `tests/nom.test.js`.

Ce dépôt est **la seule source de vérité** de LotCheck. Plusieurs conversations du projet claude.ai font évoluer l'application, et elles ne partagent pas leurs fichiers : une évolution qui n'est pas sur `main` n'existe pas pour les autres conversations, ni pour l'APK, ni pour le site.

## À chaque nouvelle version ou fonctionnalité (obligatoire, sans attendre qu'on le demande)

1. **Partir de `main` à jour** (`git pull`, ou un nouveau clone). Ne jamais repartir de l'aperçu claude.ai, d'une archive ou d'une copie locale ancienne.
2. Développer, ajouter les tests de la fonctionnalité dans `tests/`, puis lancer `npm test` : tout doit passer.
3. **Monter la version** dans `package.json` : `1.3.0` pour une fonctionnalité, `1.2.1` pour une correction. Elle donne le numéro de l'APK et le nom de la release.
4. Mettre à jour `README.md` (fonctions, fichiers, limites) et `docs/specification-technique.md`.
5. **Commit en français et push sur `main`**, avec les lignes d'attribution demandées par la session.
6. GitHub fait le reste, sans autre action :
   - `Tests et mise en ligne` : tests, puis publication du site sur GitHub Pages (le cache du service worker change à chaque commit) ;
   - `APK Android` : compilation de l'APK, publié dans les **Releases** sous le tag `v<version>`.
7. Vérifier que les deux workflows ont réussi (`https://api.github.com/repos/sairus95/alerte-panier/actions/runs`), puis donner à l'utilisateur la version, ce qui a changé et le lien de la release.
8. Si la conversation a accès au projet claude.ai, mettre à jour ses documents (`claude/application-v1-readme.md`, `claude/specification-technique.md`).

Si le push direct sur `main` est refusé, pousser une branche `v<version>-<sujet>` et le dire à l'utilisateur.

## Rapatrier un travail fait ailleurs

Une évolution faite dans une conversation sans être envoyée (aperçu claude.ai, archive, branche locale) doit être **réappliquée sur `main` à jour**, en gardant les fonctions des deux côtés en cas de conflit. Ne jamais écraser `main` avec une version plus ancienne.

## Repères techniques

- **Données** : RappelConso via deux jeux (`rappelconso-v2-gtin-espaces` pour la liste, `rappelconso-v2-gtin-trie` pour les codes-barres) ; liste européenne (`eu/alertes.json`, Safety Gate + RASFF) et rappels hors UE (`monde/alertes.json`, Canada, FDA, CPSC, FSA) produits par `donnees.yml` sur la branche `donnees` (ne pas y écrire à la main). Après un changement des règles de champs (`RULES`), augmenter `SCHEMA_V`.
- **Web** : `index.html`, `styles.css`, `core.js` (données et règles, partagé avec `sw.js`, testable sous Node avec `vm`), `app.js` (interface). Pas de framework, pas de bundler.
- **Aperçu claude.ai** (artefact « LotCheck ») : tout en un fichier, avec `window.AP_PREVIEW = true` (données d'exemple fictives, réseau bloqué) et `ocr/fra.js` à côté.
- **Android** : Capacitor 8 dans `android/`. Plugins propres : `LotCheckSysteme` (position, Overpass, mise à jour), `LotCheckApproche` (alerte à l'approche), `LotCheckVeille` (alertes application fermée, `veille/`). Les règles Java (`*Rules.java`) restent sans dépendance Android et testées en JUnit. Les branches `v*` sont compilées par le workflow APK sans publication. `npm run android:sync` copie le web dans l'APK. Dans l'APK, `NATIVE` est vrai : notifications via LocalNotifications, pas de service worker.
- **Signature APK** : clé de test du dépôt, ou clé privée via les secrets `LOTCHECK_KEYSTORE_*`.
- La base IndexedDB garde le nom `alerte-panier` : ne pas la renommer, les données des utilisateurs seraient perdues.

## Règles du produit (à respecter dans toute évolution)

- Relayer **uniquement** des sources officielles et citer la source : rappels RappelConso (France), alertes Safety Gate et RASFF (Commission européenne, onglet Europe, présentées comme « signalé dangereux dans l'UE », jamais comme un rappel français). Rappels du Canada, des États-Unis, du Royaume-Uni, d'Australie (FSANZ) et de Nouvelle-Zélande (MPI) : onglet Monde, « rappelé au Canada… », jamais comme un rappel français. Open Food Facts (ODbL) : seulement l'identification des produits (nom, marque, catalogue `off/` séparé des rappels), jamais une source de rappel. Ne jamais contourner un CAPTCHA ni une protection d'accès pour collecter des données (ni changer d'identité de navigateur pour passer un refus HTTP 403 : cas de l'ACCC australienne, laissée en lien). L'onglet Santé (ANSM, médicaments) a été retiré en 1.12.0 à la demande de l'utilisateur : ne pas le remettre sans qu'il le demande. Pas de contenu INC ou 60 Millions sans leur accord écrit.
- Le filtre par magasin ou par profil **met en avant, ne masque jamais** un rappel.
- Ne jamais écrire « produit sûr » : « aucun rappel officiel connu », « lot absent de la fiche ».
- Les données personnelles (produits, tickets, lots, foyer, position) restent sur le téléphone. Sauvegarde Android désactivée (`allowBackup="false"`).
- Foyer et fiches risques : raisons lues dans la fiche officielle seulement, aucun conseil médical ajouté, toujours un renvoi au médecin (urgence 15 ou 112). Toute fiche risque cite une source officielle. Les règles du foyer (`foyerRules`) sont partagées avec Java : relancer `npm test` régénère `foyer-cas.tsv`.
