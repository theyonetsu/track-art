# Track Art — mission complète de développement et de validation

Exécute ce mandat de bout en bout sur le dépôt Track Art quand l'utilisateur demande la reprise complète. Pour une demande ultérieure ciblée, applique les mêmes exigences au périmètre demandé. Ce document suffit pour démarrer, même si les autres documents sont absents.

## 01 — Commencer par le produit réel

Prends en charge l'analyse, la conception, l'implémentation, les migrations nécessaires, les tests, les corrections et la documentation. Lance le projet, utilise le site, observe les résultats et recommence jusqu'à validation. Un rapport seul ne termine pas la mission.

Objectif client : ouvrir une galerie privée, comprendre son forfait, choisir ses photos, payer uniquement les suppléments et récupérer ses fichiers HD, principalement sur téléphone. Objectif photographe : publier, livrer et suivre ses ventes avec un minimum d'actions. Objectif plateforme : gérer les permissions, les commissions et les incidents sans compromettre les données.

Ordre d'arbitrage : confidentialité, intégrité des données et des paiements, livraison fiable, simplicité du parcours, rapidité, qualité visuelle, maintenabilité, quantité de code. Recherche le moins de code utile possible. Refuse les raccourcis qui dégradent une garantie.

Pour chaque exigence de ce fichier, applique cette règle :
- Présente et vérifiée -> conserve-la. Réutilise les composants et conventions en place.
- Présente mais défectueuse -> reproduis, ajoute un test de régression, corrige la cause et vérifie.
- Partielle ou simulée -> termine son intégration réelle de l'interface jusqu'aux données.
- Absente et nécessaire -> crée la solution la plus simple, avec tests et intégration dans le parcours.
- Déjà couverte autrement -> documente l'équivalence sans doublon.
- Incompatible avec une règle validée -> préserve cette règle et adapte la solution. Signale les contradictions qui affectent le prix, les droits ou les engagements clients.
- Bloquée -> consigne la raison exacte, tente une solution locale, poursuis tous les travaux indépendants. Distingue simulation, test en environnement d'essai et validation réelle.

Travaille par changements courts et réversibles. Ne demande pas de confirmation à chaque phase. Protège les modifications locales de l'utilisateur. Ne publie pas, ne facture pas, n'envoie pas de vrais messages, ne modifie pas les secrets ou les données de production et n'engage pas de coût sans autorisation correspondante. Ne réinitialise pas une base existante. Ne fais aucune promesse de zéro bug.

## 02 — Établir le point de départ et organiser la reprise

1. Repère la racine Git, les instructions locales, la branche, les changements en cours, les manifestes, verrous, scripts, versions, variables requises sans leurs valeurs, services Docker et environnements. Vérifie que les tests utilisent des ressources isolées.
2. Lis README, PROJET, DESIGN, DEPLOY, AUDIT et les documents disponibles. Confronte-les aux routes, modèles Prisma, migrations, appels réseau, composants, tâches, tests et comportements observés. Consulte les références officielles correspondant aux versions installées en cas d'incertitude.
3. Conserve NestJS, Next.js, TypeScript, Prisma, PostgreSQL, MinIO local, Cloudflare R2, Sharp, Stripe, PayPal, Brevo ou SMTP, Docker et le déploiement Railway existant. Ne migre pas de pile sans nécessité démontrée.
4. Vérifie le lancement via start-dev.bat, docker-compose.yml et les scripts réels. Contrôle ports, dépendances, démarrage de PostgreSQL et MinIO, migrations locales, création des buckets privés, API, UPLOAD_API, frontend et /health. Corrige les obstacles à un lancement reproductible.
5. Cartographie chaque parcours de l'écran jusqu'à la base, au stockage, au paiement et au courriel. Recense pages, contrôles, liens, pop-ups, états et traductions. Identifie les opérations sans effet, données factices et routes orphelines.
6. Mesure l'état initial : compilation des deux applications, lint, types, tests, erreurs console et réseau, captures mobile et ordinateur, temps de chargement, poids transféré, requêtes, mémoire des imports. Sépare les problèmes antérieurs de ceux introduits.
7. Crée ou complète AUDIT.md. Pour chaque lot, indique identifiant, priorité, exigence, état initial, preuve, correction, fichiers, test, résultat, risque restant et prochaine action. Réutilise ce suivi à chaque reprise après avoir revérifié le dépôt. N'y stocke aucune donnée privée.

P0 = confidentialité, corruption, perte de données, facturation ou livraison payée en péril. P1 = parcours bloqué ou résultat incorrect. P2 = ergonomie, lenteur, maintenance. P3 = finition. Traite immédiatement les P0 confirmés. Ajoute des tests de caractérisation avant tout remaniement important. Vérifie chaque lot sans attendre la fin.

## 03 — Fixer les règles et les invariants avant de changer le code

Établis une matrice des permissions pour visiteur, détenteur d'un accès galerie, client bénéficiaire, photographe propriétaire, autre photographe et super-administrateur. Pour chaque ressource, précise lecture, modification, achat, téléchargement, suppression et expiration. Vérifie à qui appartient le forfait, notamment si plusieurs personnes partagent un lien. Distingue le droit de consulter la galerie du droit de recevoir des fichiers achetés.

Reconstitue les règles réellement configurées : forfait par quota ou photos imposées, sélection définitive, achats ultérieurs, prix unitaire ou par photo, remises, galerie complète, taxes ou frais existants, devises, arrondis, commissions, extensions, expiration, remboursement et statut des nouvelles photos ajoutées après un achat intégral. Préserve les contrats existants. N'invente aucun tarif en production.

- Sépare favoris, sélection provisoire, validation du forfait, commande, paiement et droits acquis. Une consultation ou un favori ne consomme aucun crédit.
- Autorise les changements avant validation. Explique clairement toute action irréversible. Conserve les crédits inutilisés si la règle le prévoit. Ne permets pas de renouveler indéfiniment le quota en désélectionnant des fichiers livrés.
- Déduplique les identifiants. Exclue les photos acquises du nouveau montant. Vérifie appartenance, disponibilité et éligibilité côté serveur. Un achat supplémentaire doit respecter les droits existants.
- Affiche instantanément inclus, restants, suppléments, réductions, total, devise et ventilation. Le serveur calcule le devis faisant autorité. Conserve les unités monétaires entières, la devise et la version des tarifs. Aucun calcul financier en flottants.
- Compare l'offre intégrale si disponible. Propose la meilleure offre lorsque le total la rejoint ou la dépasse, explique l'économie et laisse confirmer le contenu. Applique la règle existante de déduction des achats précédents. Évite toute option payante surprise.
- Si le prix ou le contenu change avant engagement, affiche la différence et recueille une nouvelle confirmation. Après engagement, respecte le devis accepté. Un changement de commission ne modifie pas les ventes historiques.
- Pour 0 à payer, valide les droits de manière atomique sans passer par le prestataire. Une sélection vide ne génère ni commande ni consommation.

Jeu de test isolé, sans effet sur la configuration réelle : 30 photos, 5 incluses, supplément 5 EUR, intégrale 40 EUR, aucun achat antérieur. Attendus après acceptation de la meilleure offre :

| Sélection | Suppléments ou offre | Total |
|---|---|---|
| 1 ou 5 | 0 | 0 EUR |
| 6 | 1 | 5 EUR |
| 7 | 2 | 10 EUR |
| 8 | 3 | 15 EUR |
| 12 | 7 | 35 EUR |
| 13 | 8 ou intégrale à égalité | 40 EUR |
| 20 ou 30 | intégrale | 40 EUR |

Teste aussi quota nul, illimité si pris en charge, photos prédéfinies, prix variables, achats répétés, deux suppléments déjà acquis, galerie intégrale déjà achetée, changement de devise, remise expirée, deux onglets et deux appareils.

## 04 — Intégrité des données et architecture des droits

Inspecte backend/prisma/schema.prisma et toutes les migrations, y compris les cinq signalées si toujours présentes. Examine User, Gallery, Photo, Payment, Extension et Settings ainsi que les évolutions ultérieures. Vérifie propriétaires, bénéficiaires, relations, valeurs par défaut, contraintes et suppressions en cascade.

Assure la représentation fiable des accès galerie, variantes d'image, forfaits et tarifs, sélections et lignes, commandes et lignes, transactions, commissions, droits par photo, remboursements partiels, extensions, événements de paiement traités, téléchargements et actions sensibles. Réutilise les relations existantes. Ajoute Order, OrderItem, PhotoEntitlement, WebhookEvent, AuditLog ou équivalents uniquement si la garantie manque.

- Définis clés étrangères, contraintes d'unicité adaptées, contrôles des montants et quotas, index justifiés par les requêtes, horodatage UTC et affichage localisé.
- Protège les validations concurrentes par transactions, contraintes et contrôle de version ou verrouillage ciblé. Préserve l'historique des montants, droits et commissions.
- Empêche la suppression silencieuse de photos dues. Prévois archivage, restauration et purge compatible avec les commandes en cours, prolongations et droits encore valides.
- Ajoute des migrations progressives compatibles avec les données existantes. Ne réécris pas les migrations déjà appliquées. Vérifie sur base vierge et sur copie de test représentative. Documente sauvegarde, reprise, contrôles de cohérence et retour arrière avant déploiement.

## 05 — Sécuriser les accès et les données

- Contrôle main.ts, app.module.ts, auth, actor.ts, gardes JWT, inscription, connexion, récupération, 2FA, profil, changement de rôle, révocation, déconnexion et expiration. Exige la double authentification des comptes privilégiés avec procédure de récupération contrôlée.
- Vérifie côté serveur chaque ressource et action, y compris photos, miniatures, URL signées, archives, extensions, statistiques, exports et réglages. Refuse par défaut. Isole les photographes et limite les privilèges du super-administrateur aux opérations prévues. Journalise les changements sensibles.
- Utilise des liens privés imprévisibles, expirables et révocables. Respecte le mot de passe facultatif des galeries. Évite de révéler un nom, une miniature ou des métadonnées privées avant autorisation, y compris via rendu serveur, préchargement, aperçu social et cache.
- Hache les mots de passe avec un mécanisme adapté, limite tentatives et envois, protège les codes de récupération et jetons temporaires. Vérifie signature, durée et destinataire des jetons. Utilise HTTPS, cookies HttpOnly, Secure en production et SameSite compatible avec le parcours réel. Vérifie CORS sur origines explicites, CSRF, XSS, CSP, protection contre l'encadrement, Referrer-Policy et types MIME.
- Valide DTO, paramètres, tailles, formats et limites côté serveur. Utilise les requêtes paramétrées. Limite requêtes, génération d'archives, uploads et traitements coûteux. Ne révèle ni pile technique, ni identifiants sensibles dans les erreurs.
- Garde les secrets côté serveur, sépare développement, staging et production. Examine la gestion de SECRETS-RAILWAY.txt sans afficher son contenu. Vérifie exclusions Git et éventuelle exposition historique avec résultats masqués. Prépare la migration vers un gestionnaire de secrets et signale toute rotation requise. Fournis des .env.example sans valeurs réelles.
- Vérifie dépendances et verrous. Corrige les risques confirmés sans mises à jour majeures aveugles. N'envoie pas les fichiers clients aux outils de diagnostic. Nettoie journaux, traces, captures et données d'essai.

## 06 — Fiabiliser les photographies et leur livraison

Implémente une chaîne explicite : import -> validation -> traitement -> stockage privé -> publication -> acquisition -> livraison. Distingue en attente, en cours, prête, erreur et archivée. Une photo incomplète ne doit pas être vendue.

- Valide le contenu décodable, le type réel, le poids, les dimensions et le nombre de pixels. Normalise orientation et noms. Maîtrise mémoire, concurrence et temps de Sharp. Traite les lots en arrière-plan si nécessaire. Permets reprise, annulation et nouvel essai ciblé sans doublons. Nettoie les fichiers temporaires et orphelins après vérification.
- Distingue original privé réservé au photographe, miniature légère pour la grille, aperçu limité pour la visionneuse et fichier HD final réservé au bénéficiaire. Conserve qualité, orientation, proportions et rendu colorimétrique promis. Retire les coordonnées GPS des versions diffusées. Applique le filigrane configurable aux aperçus côté serveur.
- Garde R2 et MinIO privés, avec des politiques équivalentes. Aucun original dans public/, aucune HD non acquise dans le navigateur, même masquée par CSS. Ne compte pas sur le blocage du clic droit. Une capture d'écran reste possible.
- Empêche l'indexation des galeries privées et les fuites via cache Next.js, optimiseur d'images, CDN, journaux ou partage de lien. Vérifie les droits à chaque émission d'URL signée courte. Prévois renouvellement et stratégie de révocation tenant compte de la validité résiduelle des liens.
- Livre à l'unité, en sélection et en ZIP complet des fichiers autorisés. Propose HD et web si prévus. Affiche taille, progression réelle quand elle est mesurable, préparation sinon, nouvelle tentative, reprise si supportée et confirmation exacte de l'état connu. Ne prétends pas connaître la fin d'un enregistrement local invisible au site.
- Génère les gros ZIP en flux ou en tâche de fond, sans charger l'archive entière en mémoire. Contrôle contenu, noms sûrs et uniques, intégrité, expiration et suppression des archives. Exemples : Shooting_2026_001.jpg et Shooting_2026_HD.zip.
- Prévois retour aux achats et lien de récupération sécurisé par courriel sans pièce jointe HD. Vérifie fichiers et archives sur iOS, Android, Windows et macOS selon les environnements disponibles.

## 07 — Unifier Stripe, PayPal, extensions et tâches planifiées

Centralise devis, commission, commande et livraison dans une logique métier commune. Les adaptateurs Stripe et PayPal traduisent les particularités de chaque prestataire. Ne stocke aucune donnée bancaire brute.

1. Revalide accès, sélection, disponibilité, montant, devise et bénéficiaire. Crée un instantané de la commande et une clé d'idempotence. Empêche les tentatives concurrentes incompatibles, y compris entre prestataires.
2. Sépare les états du paiement et de la livraison. Gère attente, action requise, autorisation, capture, refus, annulation, expiration, remboursement partiel ou total et litige selon le prestataire. Une autorisation seule ne vaut pas capture.
3. Vérifie les notifications selon les prescriptions du prestataire, avec corps brut si requis. Contrôle commande, environnement, destinataire, référence, devise, montant et état d'encaissement. Le retour navigateur affiche l'état du serveur. Aucun déblocage sur un simple paramètre de succès.
4. Déduplique événements et opérations métier, même pour des événements différents concernant le même paiement. Traite retards, désordre et répétitions. Persiste durablement avant acquittement. Attribue droits, crédits, commission et extension une seule fois dans une transaction cohérente.
5. Sépare livraison, création d'archive et envoi de courriel des appels externes fragiles. Enregistre le travail restant, relance avec délais bornés et alerte après échecs. Si le paiement est reçu et le stockage indisponible, conserve les droits, affiche « Paiement reçu, fichiers en préparation » et reprends sans redemander de paiement.
6. Réconcilie périodiquement les statuts incertains auprès du prestataire. Prévois traitement d'un encaissement tardif après expiration et détection de paiements distincts pour le même achat. Ne rembourse pas automatiquement hors des règles validées.
7. Vérifie jobs de rappels, purge, paiements abandonnés et prolongations avec plusieurs instances. Empêche doubles envois et double prolongation. Revérifie les conditions juste avant purge. Une panne Brevo ou SMTP ne doit pas annuler un droit acquis.
8. Teste les deux prestataires en environnement d'essai, retours, annulations, fermeture d'onglet, événements répétés et reprise après interruption. Utilise des doubles locaux si les accès manquent, en signalant la validation externe restante.

## 08 — Simplifier le dépôt sans le reconstruire

Arborescence indicative. Les accolades regroupent des alternatives ou fichiers voisins. Garde les chemins déjà cohérents. Préserve URL, contrats API, scripts, imports, commandes Docker, CI et configuration Railway. Ne déplace pas de fichier pour satisfaire un dessin. N'ajoute ni dossier vide, ni seconde implémentation.

```text
track-art/
  backend/
    prisma/{schema.prisma,migrations/}
    src/
      main.ts  app.module.ts  health.controller.ts
      common/{decorators,filters,guards,pipes}/
      config/  prisma/
      auth/  users/  galleries/  photos/  settings/
      payments/  storage/  image-processing/  email/  jobs/
    test/  .env.example  package.json
  frontend/
    app/
      layout.tsx  page.tsx  globals.css  loading.tsx
      error.tsx  global-error.tsx  not-found.tsx
      (public)/{inscription,contact,aide}/
      (legal)/{cgv,confidentialite,cookies,mentions-legales,remboursement}/
      g/[slug]/{page.tsx,GalleryGate.tsx,GalleryClient.tsx,i18n.ts}
      admin/{login,dashboard,compte,gallery/[id],ventes,plateforme}/
    components/{ui,layout,feedback}/
    features/{gallery,checkout,downloads,authentication,dashboard,administration}/
    lib/{api,format,validation}/  lib/legal.ts
    styles/tokens.css  i18n/  public/{fonts,icons,branding}/  tests/
  tests/e2e/
  docs/{PROJET,ARCHITECTURE,DESIGN,BUSINESS_RULES,SECURITY,DEPLOY,TESTS,AUDIT}.md
  scripts/check.bat  start-dev.bat  docker-compose.yml
  .github/workflows/ci.yml  .editorconfig  .gitignore  AGENTS.md  README.md
```

- Backend : contrôleurs pour le transport, services pour les règles, DTO pour les entrées, policies pour les permissions, Prisma pour les données. Exemple galleries/{galleries.module.ts,galleries.controller.ts,galleries.service.ts,galleries.service.spec.ts,dto/,policies/}. Conserve common pour ce qui est réellement partagé.
- Paiements : payments.module.ts, payments.controller.ts, payments.service.ts, pricing.service.ts, commission.service.ts, fulfillment.service.ts, providers/{stripe,paypal}.provider.ts, webhooks/{stripe,paypal}.controller.ts, dto/ et tests/ selon la complexité.
- Galerie : page.tsx conserve le rendu serveur et les métadonnées sûres. GalleryGate contrôle l'entrée visuelle. GalleryClient orchestre l'écran. Examine le fichier signalé à environ 700 lignes. Isole les responsabilités réelles, en conservant une seule source d'état.
- Découpage possible dans features/gallery/components : GalleryHeader, GalleryGrid, PhotoCard, PhotoViewer, SelectionBar, SelectionDrawer, GalleryStatus et GalleryGate si déplacé. Hooks useGallery, useSelection et usePhotoViewer si utiles. Regroupe types, fonctions pures et tests près du métier. Ne conserve pas deux GalleryClient ou deux catalogues de traductions.
- Checkout : CheckoutSummary, PaymentButtons, PaymentStatus, useCheckout. Downloads : DownloadButton, DownloadProgress, useDownload. Garde les opérations sensibles côté serveur.
- Examine api.ts, API, UPLOAD_API, ui.tsx, globals.css, SiteHeader, SiteFooter, Logo, Reveal et legal.ts. Unifie erreurs HTTP, authentification, annulation, délais et reprise sans réessayer aveuglément une mutation. Sépare transport et appels métier si nécessaire. Ne duplique pas les règles commerciales entre frontend et backend.
- TypeScript strict, noms explicites, fonctions courtes, retours anticipés, dépendances à sens clair, variables centralisées, commentaires sur les raisons complexes. Élimine code mort confirmé, styles inutiles, imports obsolètes, duplications, états dérivables et effets redondants. Évite dépendances circulaires, exceptions avalées, contournements de types et abstractions spéculatives. Limite le JavaScript client. Préfère CSS et APIs natives quand suffisants.
- Repères de revue en lignes : composant simple 20-100, complexe 100-250, page 30-150, hook 30-150, service 100-300, contrôleur 30-150. Un dépassement invite à relire. Aucune découpe imposée, aucune minification manuelle.

## 09 — Construire une identité graphique commune

Capture les pages existantes avant modification. Préserve la marque validée. Vise une galerie premium, calme et photographique. Privilégie les images, les blancs, l'alignement et une action principale évidente. Retire la décoration gratuite, les pop-ups répétés, les textes redondants et les menus inutilement profonds.

Centralise les choix dans les variables existantes ou tokens.css. Valeurs de départ si la charte manque :
- Fond #FAFAFA, surfaces #FFFFFF, texte et action #171717, texte secondaire #666666, bordure décorative #E8E8E8, texte sur action #FFFFFF, succès #18794E, erreur #B42318, visionneuse #101010. Renforce les contours interactifs si nécessaire. Ne transmets jamais un état par la seule couleur.
- Police existante ou Inter/Geist, seconde famille uniquement si justifiée, trois à quatre graisses, courant autour de 16 px, interligne confortable, titres courts et hiérarchie régulière.
- Espacements 4, 8, 12, 16, 24, 32, 48, 64, 96 px. Rayons 6, 10, 16 px selon fonction, généralement 8-12 px sur les contrôles. Boutons et cibles tactiles autour de 44-48 px. Ombres rares. Une famille d'icônes cohérente.
- Réutilise Button (primaire, secondaire, danger, en cours), Input, Checkbox, Select, Dialog, Drawer, Badge, Card, Dropdown, Tooltip, Skeleton, Progress, Toast, EmptyState et les composants de navigation. Unifie les variantes sans dépendance de plus si inutile.
- Prévois pour chaque contrôle les états pertinents : initial, survol, focus visible, appui, sélection, désactivation avec motif, chargement, succès, erreur, vide, hors ligne et expiré. Chaque bouton agit réellement. Chaque attente a une issue ou une action de secours. Les erreurs indiquent quoi faire sans exposer de détails internes.

## 10 — Réaliser les écrans et parcours de bout en bout

Évite de créer une page par action. Utilise page, panneau, dialogue ou état intégré selon le besoin de navigation, de retour et de partage.

### Public et accès

Accueil épuré avec accès direct aux photos, connexion photographe et inscription. Vérifie contact, aide, FAQ, récupération d'accès, en-tête, pied de page, logo et toutes les destinations existantes. Conserve les cinq pages d'information et leurs liens, sans inventer des obligations nationales ou des informations d'entreprise. Prévois chargement, erreur locale et globale, 404, accès refusé, galerie vide, expirée avec demande de prolongation, maintenance et réessai. Évite les impasses.

### Client

1. Lien privé ou QR code -> accès sécurisé avec code ou mot de passe si configuré -> galerie. Évite la création de compte supplémentaire quand le mécanisme existant suffit. Conserve la destination après réauthentification.
2. En-tête discret avec logo, titre, nombre de photos, sélection, téléchargements et aide. Affiche clairement quota, prix et échéance avant l'engagement. Grille progressive, proportions préservées, sans étirement ni recadrage involontaire des visages. Repères de colonnes : très petit mobile 1-2, mobile 2, tablette 3, ordinateur 3-4, grand écran 4-6.
3. Distingue ouverture, sélection, favoris éventuels et statut acquis. Sauvegarde la sélection automatiquement par galerie et bénéficiaire. Signale les changements non synchronisés. Protège les choix privés sur appareil partagé. Résous les conflits entre onglets sans écrasement silencieux.
4. Visionneuse plein écran : précédent, suivant, balayage, zoom, pincement, double-tap ou double-clic, flèches clavier, Échap, compteur « 12 / 48 », sélection et masquage temporaire des commandes. Précharge raisonnablement les voisins. Restaure focus, défilement et photographie au retour. Évite les conflits entre zoom et balayage.
5. Barre persistante sans masquer la dernière ligne ni les zones sûres du téléphone. Exemple : « 7 photos sélectionnées · 5 incluses · 2 supplémentaires · 10,00 EUR · Voir ma sélection ». Actualise au moindre changement. Permets de filtrer la sélection, retirer une photo et revenir à la grille.
6. Récapitulatif modifiable avec miniatures, forfait, supplément, offre intégrale et total. À zéro, validation directe explicite. Sinon, paiement Stripe ou PayPal. Annulation ou refus -> sélection conservée. Attente -> statut réactualisable sans relancer le paiement. Succès confirmé -> fichiers, reçu, retéléchargement et achats ultérieurs. Contact accessible en cas de problème.

### Photographe

Connexion, 2FA, récupération, profil et compte. Tableau de bord avec recherche, filtres, statuts, dates, ventes et revenus. Création rapide, duplication des réglages, modification, archivage, restauration et suppression protégée. Import multiple par glisser-déposer et sélecteur mobile, progression globale et individuelle, reprise, erreurs ciblées, ordre des photos, couverture, réglages groupés, filigranes, prix, forfaits, promotions selon droits, accès et échéances. Prévisualisation fidèle sans achat ni consommation de crédit. Publication après vérification, copie du lien, QR code, envoi et renvoi, gestion des clients et des sélections selon permissions. Historique des commandes, commissions, revenus, téléchargements autorisés, remboursements et prolongations. Affiche les conséquences avant une suppression.

### Super-administrateur

Protège /admin/plateforme et les API associées. Gestion des photographes, droits par compte, paramètres généraux, tarifs et commissions autorisés, statistiques globales, stockage, état des services, opérations sensibles, erreurs de livraison et commandes à réconcilier. Fournis des actions de reprise sûres, traçables et protégées contre les répétitions. Distingue paiements bruts, remboursements, commissions et revenus nets par devise.

### Langues et contenus

Vérifie français, anglais et espagnol dans toutes les interfaces multilingues, notamment galerie, erreurs, pluriels, prix, dates, courriels et retours de paiement. Conserve la langue pendant la navigation. Utilise un repli explicite sans clé brute. Teste les textes longs, noms de fichiers, accents et petites largeurs.

## 11 — Harmoniser les transitions et la navigation

Utilise des durées communes, transform et opacity, avec une courbe fluide telle que cubic-bezier(.16,1,.3,1). Valeurs indicatives en millisecondes :

| Interaction | Effet | Durée |
|---|---|---|
| Survol / appui | variation de couleur / légère réduction | 150 / 100 |
| Accueil vers connexion | fondu léger | 180 |
| Connexion vers tableau de bord | apparition progressive | 180 |
| Tableau de bord vers galerie et pages ordinaires | transition courte sans écran blanc | 180 |
| Chargement d'une image | fondu dans l'espace réservé | 250 |
| Sélection / ajout d'un supplément | coche et compteur actualisé | 180 |
| Ouverture / fermeture de photo | agrandissement depuis la miniature / retour exact | 250 / 200 |
| Photo suivante | glissement ou fondu | 200 |
| Panier | panneau latéral sur ordinateur, inférieur sur mobile | 250 |
| Dialogue | fondu et léger agrandissement | 200 |
| Notification et confirmation | apparition discrète | 200 |
| Téléchargement | progression réelle | selon le transfert |
| Suppression | retrait après confirmation serveur | 180 |
| Erreur | message près de l'action, persistant si nécessaire | immédiat |

Aucune attente artificielle. N'intercepte pas inutilement le retour navigateur. Préserve l'historique, interromps les transitions obsolètes, respecte prefers-reduced-motion. Évite clignotements, doubles animations, sauts de contenu et défilement du fond sous un dialogue. Gère focus initial, confinement dans les dialogues, fermeture intuitive et retour du focus au déclencheur.

## 12 — Vérifier responsive, accessibilité et performances

- Teste 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 et 2560 px, les seuils intermédiaires, portrait et paysage. Vérifie Safari iPhone, Chrome Android, Chrome, Firefox, Edge et Safari ordinateur selon disponibilité. Distingue émulation et appareil physique.
- Contrôle clavier seul, lecteur d'écran si disponible, structure sémantique, libellés, textes alternatifs utiles et discrets, contrastes, messages de statut, zoom 200 %, zones sûres, clavier virtuel, tactile et appareil lent. Aucun bouton tronqué, inaccessible, masqué ou activé au seul survol. Aucun débordement horizontal involontaire.
- Compare captures avant/après des pages et états pertinents, inspecte-les réellement. Examine alignements, marges, lisibilité, cadrages, superpositions, stabilité, console et requêtes en échec.
- Cibles : LCP <= 2,5 s, INP <= 200 ms, CLS <= 0,1 au 75e percentile des visites réelles quand mesurables. Lighthouse performance et accessibilité >= 95 en conditions documentées. Zéro erreur JavaScript non gérée sur les parcours testés. Ne confonds pas mesure de laboratoire et données terrain.
- Mesure en build de production local avec petite et grande galerie, cache froid puis chaud et réseau ralenti. Compare poids, requêtes, mémoire, latence, rendus et traitement des lots. Documente les écarts.
- Optimise miniatures adaptées, WebP/AVIF si bénéfiques, tailles responsives, dimensions réservées, image principale prioritaire, chargement différé hors écran, pagination progressive et virtualisation si mesurée utile. Compression, cache privé maîtrisé, chargement à la demande, réduction du JavaScript, annulation des requêtes périmées, suppression des N+1 Prisma, nettoyage des écouteurs et URL temporaires. Vérifie que le gain ne dégrade ni confidentialité ni qualité.

## 13 — Tester les pannes et les parcours complets

Utilise les outils de test existants. Complète au besoin par les outils compatibles les plus simples, par exemple Jest ou Vitest pour les unités et Playwright pour les parcours. Ne double pas les frameworks. Utilise des données synthétiques, deux photographes, plusieurs clients, un super-administrateur, des galeries privées distinctes et des horloges contrôlées.

| Scénario | Preuve attendue |
|---|---|
| Rafraîchissement, retour, fermeture, session expirée | reprise autorisée sans perte ni exposition entre comptes |
| Réseau lent, hors ligne, coupure pendant sélection | état explicite et resynchronisation contrôlée |
| Double-clic, onglets concurrents, deux appareils | crédits et commande cohérents, aucune double livraison injustifiée |
| Galerie vide, lien révoqué, mauvais code, autre bénéficiaire | message utile, aucun contenu privé transmis |
| Photo manquante ou corrompue | remplacement et nouvel essai ciblé, galerie utilisable |
| Import interrompu, fichier dupliqué, lot volumineux | reprise sans perte des succès ni doublon |
| Forfait seul, supplément, intégrale, retour après plusieurs jours | prix, droits et fichiers exacts pour chaque scénario |
| Annulation, refus, paiement différé, fermeture après paiement | sélection conservée, aucun déblocage prématuré, reprise automatique |
| Notifications répétées, tardives ou désordonnées | une seule attribution et une seule commission |
| Encaissement confirmé, panne base, stockage ou courriel | réconciliation, livraison récupérable et aucune nouvelle facturation |
| Tarif modifié, expiration pendant paiement, extension concurrente | règle documentée respectée et historique conservé |
| Remboursement partiel ou total | comptabilité, commissions et droits conformes à la règle |
| ZIP interrompu, URL expirée, fichier indisponible | renouvellement après contrôle, archive valide et complète |
| Rappel, purge et redémarrage simultanés | aucun envoi doublé, aucune suppression indue |
| Service indisponible, erreur 404 ou 500 | message compréhensible, réessai ou destination sûre |
| Changement de rôle, accès à une ressource d'un autre compte de test | refus serveur et isolation des caches |

Automatise les calculs, transitions d'état et permissions en tests unitaires. Couvre en intégration API, PostgreSQL, stockage local, Sharp, tâches, courriels et adaptateurs de paiement. Vérifie en bout en bout la création par le photographe jusqu'au téléchargement et au suivi de vente, puis les actions super-admin. Compare le contenu réel des fichiers livrés à la sélection attendue. Teste les échecs et les reprises, pas seulement les messages de succès. Ajoute des contrôles de régression visuelle stables pour les écrans clés.

## 14 — Livraison reproductible et surveillance

- Sépare développement local, staging et production. Vérifie les variables nécessaires, versions, domaines, URLs de retour, CORS, cookies, buckets, limites d'import et configuration des prestataires. Garde des commandes simples et documentées, notamment sous Windows.
- Automatise dans la CI existante ou crée un contrôle adapté : installation depuis les verrous -> formatage vérifié -> lint -> types -> tests unitaires -> intégration -> builds backend et frontend -> parcours automatisés -> comparaison visuelle -> validation de livraison. Ne déploie pas automatiquement sans autorisation.
- Vérifie /health et la disponibilité des dépendances sans divulgation. Prépare journaux structurés, identifiants de corrélation, alertes sur erreurs, latence, achats sans droits, échecs de traitement, files bloquées, tâches absentes, stockage, coûts et certificats. Réutilise les services existants.
- Prévois sauvegardes chiffrées indépendantes de la base et des originaux. Teste la restauration isolée et la cohérence fichiers/base. Documente retour arrière compatible avec les migrations, reprise après incident, vérifications après déploiement et renouvellement des certificats. Si publication autorisée, vérifie les parcours essentiels après livraison sans transaction réelle non autorisée.

## 15 — Revue finale, preuves et reprise

Après chaque lot, relis le diff, supprime les changements inutiles, contrôle les effets de bord, lance les vérifications ciblées et corrige toute régression introduite. À la fin, relance la suite complète, les deux compilations, les parcours clés et la revue visuelle. Ne désactive aucune garantie, ne masque pas un échec et ne remplace pas un test pertinent par une assertion plus faible.

Effectue une seconde revue critique sous les angles architecture, backend, frontend, sécurité défensive, qualité, design, photographe pressé, client sur téléphone et personne peu à l'aise avec Internet. Vérifie en particulier que le client sait quelles photos sont incluses, combien il paiera, quand son choix devient définitif et où récupérer son achat après une interruption. Corrige les défauts confirmés, puis reteste.

Maintiens les documents existants sans dupliquer les informations. README explique l'installation et les commandes, PROJET les parcours, ARCHITECTURE les modules et flux, DESIGN la charte et les états, BUSINESS_RULES les exemples commerciaux, SECURITY les permissions, TESTS les scénarios, DEPLOY le déploiement et la restauration, AUDIT les preuves et la reprise. Crée les sections ou fichiers manquants si utiles. Ce mandat reste autonome.

Une exigence est terminée lorsque le comportement est intégré, les cas limites et permissions contrôlés, l'interface vérifiée et les tests pertinents réussis. Une compilation seule ne prouve aucun parcours. Une validation indisponible reste explicitement non vérifiée.

Si une interruption survient, écris dans AUDIT.md le dernier lot vérifié, les changements en cours, les commandes reproductibles, les blocages et la prochaine action exacte. Lors de la reprise, vérifie ce qui a changé et poursuis sans refaire inutilement les phases validées.

Compte rendu final concis : état de livraison, corrections et créations, simplifications, fichiers clés, tests réellement exécutés et résultats, mesures avant/après, limites de vérification, risques résiduels et décisions indispensables. Signale tout P0 ou P1 ouvert en tête. Ne déclare pas le produit prêt si un parcours critique reste bloqué ou sans preuve suffisante.
