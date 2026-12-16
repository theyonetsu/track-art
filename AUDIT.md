# Journal des lots — mandat du 16 décembre 2026

Tenu au format demandé par le mandat (`AGENTS.md`). Un lot par correction
livrée. « Preuve » renvoie à une mesure réelle, jamais à une supposition.
Les défauts **non corrigés** restent décrits plus bas, dans « Défauts résiduels ».

| Id | Priorité | Exigence | État initial | Preuve du défaut | Correction | Fichiers | Test | Résultat | Risque restant | Prochaine action |
|----|----------|----------|--------------|------------------|------------|----------|------|----------|----------------|------------------|
| L01 | P0 | Un photographe ne voit que ses galeries | Un jeton d'accès galerie, signé avec le même secret et sans `sub`, passait le guard ; `{ userId: undefined }` fait disparaître le filtre Prisma | Appel réel des cinq routes admin avec un vrai jeton de galerie : réponses 200 avec les galeries d'autrui, e-mails clients, URL HD signées, chiffre d'affaires | `JwtStrategy.validate` refuse tout jeton portant `kind` ou sans `sub`, et relit le compte en base ; `ownerWhere()` lève plutôt que de rendre un filtre vide | `backend/src/auth/jwt.strategy.ts`, `backend/src/auth/actor.ts` | `actor.spec.ts` (6 cas), `jwt.strategy.spec.ts` (5 cas) | Les cinq routes répondent 401 « Ce jeton n'ouvre pas l'espace photographe. » en production | Aucun connu sur ce chemin | — |
| L02 | P0 | Un paiement n'est acquis que si PayPal l'a réellement encaissé | Une route webhook anonyme marquait un paiement `completed` sans vérification d'origine | `POST` anonyme sur la route → paiement passé à `completed`, photos livrées, chiffre d'affaires fictif | Route supprimée, avec un commentaire décrivant ce qu'exigerait une implémentation correcte (vérification de signature PayPal) | `backend/src/payments/payments.service.ts`, `payments.controller.ts` | Vérification en production | La route répond 404 | Les paiements dépendent du retour navigateur : un client qui ferme l'onglet pendant la capture doit relancer | Implémenter la vérification de signature webhook avant d'ouvrir des volumes |
| L03 | P0 | Le forfait de photos incluses ne peut pas être dépassé | Course entre deux confirmations simultanées + tranche gratuite prise dans un ordre non déterministe | Deux confirmations lancées en même temps sur un quota de 1 → 2 photos offertes | Transaction `Serializable`, `orderBy [{price:'desc'},{id:'asc'}]`, nouvelle tentative sur erreur P2034, condition `unlocked:false` rejouée à l'écriture | `backend/src/galleries/galleries.service.ts` | `galleries.service.spec.ts` (11 cas, dont la course P2034) | Même essai : un 201, un 400, 1 photo offerte | Le verrou coûte une annulation possible sous très forte charge ; une seule reprise est tentée | Surveiller les avertissements « confirmation concurrente » |
| L04 | P0 | Le montant encaissé correspond à la commande | Seul le statut `COMPLETED` de PayPal était vérifié | Lecture du code : une capture partielle ou en dollars passait pour un paiement complet | Contrôle montant + devise, tolérance d'un centime, journal d'écart | `backend/src/payments/payments.service.ts` | `payments.service.spec.ts` (capture partielle, devise USD, arrondi d'un centime, rejeu) | 6 cas verts | PayPal peut ne pas renvoyer de montant : le code journalise alors un avertissement et laisse passer | Décider si l'absence de montant doit bloquer |
| L05 | P1 | Ne jamais annoncer un envoi d'e-mail qui n'a pas eu lieu | `actif` se contentait de constater que `SMTP_HOST`/`SMTP_USER` étaient renseignés ; l'hébergeur bloque le SMTP sortant | Ports 587 **et** 465 testés depuis la production : « Connection timeout » dans les deux cas. L'interface proposait un bouton condamné | Envoi par l'API HTTP de Brevo ; `smtpOperationnel` n'est vrai qu'après un `verify()` réussi ; les trois envois rendent un booléen ; `sendLink` lève au lieu de rendre `{sent:true}` | `backend/src/email/email.service.ts`, `galleries.service.ts`, `health.controller.ts`, `frontend/app/components/ui.tsx`, `admin/dashboard/page.tsx` | `email.service.spec.ts` (10 cas) | `/health` annonce `smtp: unreachable`, `email: none` tant que `BREVO_API_KEY` est absente ; le bouton d'envoi est désactivé | Aucun e-mail ne part tant que la clé Brevo n'est pas posée : c'est assumé et affiché | Poser `BREVO_API_KEY` quand le compte expéditeur sera validé |
| L06 | P1 | Les adresses e-mail ne traînent pas dans les journaux | Adresses clients écrites en clair dans les logs de l'hébergeur | Lecture des journaux de production | Masquage `c***d@studio.fr` sur tous les points de journalisation | `backend/src/email/email.service.ts` | `email.service.spec.ts` (3 cas de masquage) | 3 cas verts | — | — |
| L07 | P1 | L'envoi des photos ne doit pas décourager l'usage | Upload séquentiel via le proxy Next, qui retamponne le corps de la requête | Mesure : 20 Mo via le proxy = 500 en 31,3 s ; même fichier en direct = 201 en 4,8 s | Envoi direct au backend (`NEXT_PUBLIC_DIRECT_API_URL`), découpe par poids (40 Mo) et par nombre (20), 3 ouvriers parallèles côté client et serveur, garde `beforeunload` | `frontend/app/lib/api.ts`, `admin/gallery/[id]/page.tsx`, `frontend/Dockerfile`, `backend/src/photos/photos.service.ts` | Mesure de bout en bout | 30 Mo / 6 photos en 5,5 s, soit 0,92 s par photo contre ~2,4 s (×2,6), ordre conservé | Un envoi reste interrompu si l'onglet est fermé malgré l'avertissement | Reprise sur interruption, si le besoin se confirme |
| L08 | P1 | Le paiement doit être compréhensible du premier coup | Le formulaire de carte s'ouvrait hors écran : il fallait deviner qu'il fallait descendre | Inspection du DOM : conteneur de hauteur 0 avec un `scrollHeight` de page à 1399 px | Tiroir centré sur grand écran, collé en bas sur mobile, en-tête fixe, corps défilant avec `overscroll-contain`, défilement du document verrouillé, `role="dialog" aria-modal` | `frontend/app/g/[slug]/GalleryClient.tsx`, `globals.css` | Vérification visuelle 1440×900 et 375×812 | Tiroir entièrement visible dans les deux cas | — | — |
| L09 | P1 | Les boutons PayPal doivent réapparaître à la réouverture | Le nettoyage retirait le script et supprimait `window.paypal` ; or le SDK ne se charge qu'une fois par page, donc `render()` restait bloqué | Reproduction donnée par l'utilisateur, puis mesure : `scriptPresent: true`, `windowPaypal: "object"`, `iframes: 0` | Cache du SDK au niveau du module, nettoyage limité à `boutons.close()`, délai de 15 s puis message d'erreur et bouton « Réessayer » | `frontend/app/g/[slug]/GalleryClient.tsx` | Ouverture / fermeture / réouverture successives sans recharger la page | Les boutons reviennent à chaque réouverture | Si le SDK PayPal est bloqué par un filtre, un message explicite le dit | — |
| L10 | P2 | Obligations légales françaises avant mise en ligne | Pas de politique de confidentialité, de politique cookies, de page de remboursement, ni de renonciation au droit de rétractation | Lecture des pages publiées | Pages dédiées, bandeau de consentement, mention de renonciation avant les trois parcours de paiement, configuration unique dans `legal.ts` sans aucune information inventée | `frontend/app/lib/legal.ts`, `cookies/page.tsx`, `remboursement/page.tsx`, `confidentialite`, `cgv`, `mentions-legales`, `g/[slug]/i18n.ts` | Relecture page par page | Pages en ligne, identité éditeur laissée à « À COMPLÉTER » | **Bloquant pour la mise en ligne** : LCEN art. 6 III impose l'identité de l'éditeur | Renseigner nom, SIRET et adresse dans `legal.ts` |
| L11 | P2 | Accessibilité : contraste, cibles, lecteurs d'écran | Contrastes sous 4,5:1, photos cliquables sans nom accessible, imbrication de boutons invalide | Mesure des contrastes, lecture de l'arbre d'accessibilité | Couleurs reprises (`--color-muted`, `--color-terracotta`, `--color-line-strong`), deux vrais boutons par photo, noms accessibles traduits, anneau de focus global, lien d'évitement, cibles de 24 px | `frontend/app/globals.css`, `g/[slug]/GalleryClient.tsx`, `i18n.ts`, `admin/login/page.tsx` | Contrôle des contrastes et de l'arbre | Conforme WCAG 2.1 AA sur les textes et éléments contrôlés | Pas d'audit complet par lecteur d'écran réel | Passage au lecteur d'écran avant ouverture commerciale |
| L12 | P2 | Le dépôt doit pouvoir se vérifier tout seul | Zéro test, aucune intégration continue, pas de script `test` | `find` sur `*.spec.ts` / `*.test.ts` : aucun résultat ; `.github/` absent | Jest + ts-jest, 50 tests unitaires sur les règles d'argent et de cloisonnement ; double de `bcrypt` pour rester indépendant du binaire natif ; CI GitHub Actions (types, compilation, lint, tests, recherche de secrets suivis par git) | `backend/jest.config.js`, `backend/test/bcrypt-mock.js`, 5 fichiers `*.spec.ts`, `.github/workflows/ci.yml` | `npm test` | 5 suites, 50 tests, verts en 2,9 s | Aucun test d'intégration avec base réelle ni test de bout en bout | Ajouter un test d'intégration sur un Postgres jetable |
| L13 | P3 | Le lint ne doit signaler que de vraies erreurs | 21 erreurs eslint, dont des apostrophes non échappées et un import mort | `npx eslint .` | Import `API` retiré, expression ternaire inutilisée remplacée par un `if`, apostrophes typographiques, deux règles du compilateur React 19 passées en avertissement avec justification écrite | `frontend/app/admin/gallery/[id]/page.tsx`, `g/[slug]/GalleryClient.tsx`, `page.tsx`, `eslint.config.mjs` | `npx eslint .` | 0 erreur, 14 avertissements documentés | Les avertissements signalent un rendu supplémentaire, pas un bug | Les reprendre si le compilateur React devient bloquant |
| L14 | P2 | La compilation doit produire un chemin de sortie déterministe | La présence de `prisma/seed.ts` faisait remonter le `rootDir` déduit par `tsc` : `dist/src/main.js` en local, `dist/main.js` dans l'image ; `start:prod` visait un fichier inexistant localement, et les tests ajoutés partaient dans l'image de production | `rm -rf dist && npx nest build` : sortie dans `dist/src/`, et `find dist -name '*.spec.*'` remontait les tests compilés | `tsconfig.build.json` fixe `rootDir: "./src"`, limite la compilation à `src/**/*` et exclut `test` et `**/*.spec.ts` ; le `Dockerfile` le copie | `backend/tsconfig.build.json`, `backend/Dockerfile` | `rm -rf dist && npx nest build` | `dist/main.js` présent, aucun `*.spec.js` dans `dist` | Un ancien commit peut encore contenir un `dist/` suivi par git | Vérifier `git ls-files backend/dist` |
| L15 | P1 | Un mot de passe ne doit pas pouvoir être essayé en boucle | Aucune limitation de débit : le mot de passe d'une galerie (4 caractères suffisent) et celui d'un compte s'essayaient sans compteur, et le code à six chiffres de la 2FA se devinait par force brute | Lecture du code : ni `@nestjs/throttler` ni compteur d'échecs sur `POST /galleries/:slug/access` ni sur `POST /auth/login` | `ThrottlerGuard` global (50 / 10 s, 300 / min) et plafonds serrés par route sur l'accès galerie, la connexion, le changement de mot de passe, les codes 2FA et l'inscription | `backend/src/app.module.ts`, `auth/auth.controller.ts`, `galleries/galleries.controller.ts`, `package.json` | `app.module.spec.ts` (montage complet du module) | 51 tests verts, application montée avec le guard | Le compteur est en mémoire : il se remet à zéro au redémarrage et ne se partage pas entre plusieurs instances | Passer le compteur sur Redis le jour où la production tourne à plus d'une instance |
| L16 | P2 | La sonde publique ne doit rien révéler de l'installation | `/health` publiait sans jeton l'état de PayPal, Stripe, du courrier, du stockage et le mode `live`/`sandbox` | Appel anonyme de `/health` en production | `/health` réduit à `{ status, time }` ; diagnostic complet déplacé sous `/health/detail`, derrière `JwtAuthGuard` + `SuperAdminGuard` | `backend/src/health.controller.ts` | `npx tsc --noEmit`, recherche d'appels à `/health` dans le frontend (aucun) | Sonde publique muette, détail réservé au super-administrateur | La sonde de l'hébergeur doit continuer de viser `/health` (inchangé) | Vérifier le réglage de healthcheck côté hébergeur après déploiement |

## Inventaire de référence (phase 02 du mandat)

Mesuré le 16/12/2026, pas supposé.

| Contrôle | Commande | Résultat |
|----------|----------|----------|
| Types backend | `npx tsc --noEmit` | passe |
| Compilation backend | `npm run build` (`nest build`) | passe |
| Tests backend | `npm test` | 5 suites, 50 tests, verts |
| Types frontend | `npx tsc --noEmit` | passe |
| Lint frontend | `npx eslint .` | 0 erreur, 14 avertissements |
| Compilation frontend | `npx next build` | passe — 18 routes (16 statiques, 2 dynamiques) |
| Intégration continue | `.github/workflows/ci.yml` | 3 travaux : backend, frontend, secrets |

Deux limites d'environnement, sans rapport avec le code : la machine de
développement conserve des binaires natifs Windows (`bcrypt`, SWC), donc la
compilation et les tests ont été rejoués dans un conteneur Linux ; et
`fonts.googleapis.com` n'est joignable depuis aucun des deux environnements de
contrôle, alors que la plateforme d'hébergement y accède sans difficulté. La
compilation du frontend a donc été vérifiée avec les trois polices remplacées
par des doubles dans une copie jetable — le reste du code étant compilé tel
quel. `next/font` téléchargeant les polices **à la compilation**, aucun appel
vers Google ne part depuis le navigateur du visiteur : c'est le comportement
souhaité pour le RGPD.

---

# Défauts résiduels — audit du 16 décembre 2026

Audit complet du backend après mise en production de PayPal. Ce document liste
ce qui **n'a pas** été corrigé, avec la cause et le correctif envisagé. Ce qui a
été corrigé est dans l'historique git (`ebf0dcf`, `5cc5490`, `fcde23c`).

Chaque point a été vérifié dans le code, pas supposé.

---

## 1. Une galerie expirée est détruite avec les photos payées ET la comptabilité

`prisma/schema.prisma:129` — `Payment.gallery` est en `onDelete: Cascade`.
`jobs/jobs.service.ts:67` — `purgeExpiredGalleries` supprime la galerie à 03:00.

Supprimer une galerie expirée efface donc **toutes ses lignes `Payment`** :
montants, commissions, parts photographe. Les ventes disparaissent de
`/payments/mine` et de `platformStats()`, qui deviennent rétroactivement faux.
Obligation comptable : les justificatifs se conservent 10 ans (Code de commerce,
art. L123-22) — or la politique de confidentialité publiée annonce précisément
cette durée. Le code la contredit.

Deuxième effet : les photos **payées** par le client sont supprimées de R2 en
même temps, sans délai de grâce ni avertissement autre que l'e-mail (qui ne part
pas aujourd'hui).

Correctif : rendre `Payment.galleryId` optionnel avec `onDelete: SetNull`, en
dupliquant au passage le titre de la galerie sur la ligne de paiement pour
garder un libellé lisible. Migration Prisma requise, donc à faire quand la base
peut être sauvegardée avant.

## 2. La prolongation payante est inaccessible quand elle servirait

`galleries/galleries.service.ts:212` — `assertPublicAccess` lève
« Galerie expirée » avant toute logique de paiement. `createExtensionOrder`
passe par elle. Le client qui découvre sa galerie expirée ne peut donc pas la
prolonger : la seule fenêtre utile est celle où la fonctionnalité est fermée.

Correctif : autoriser le parcours de prolongation sur une galerie expirée mais
non encore purgée, en gardant l'interdiction de voir ou télécharger les photos
tant que le paiement n'est pas passé.

## 3. Le déblocage manuel consomme le forfait du client

`photos/photos.service.ts:110` écrit `{ unlocked: true, paid: false }`, soit
exactement la signature d'une « photo incluse consommée » pour `getQuota`
(`galleries.service.ts:264`). Un photographe qui offre 10 photos sur un forfait
de 30 n'en laisse plus que 20 à son client, sans aucun message. Le geste
commercial se retourne contre lui.

Correctif : un troisième état. Mettre `paid: true` suffirait côté quota mais
afficherait « Payée » sur une photo offerte, ce qui serait faux. Il faut un
champ `offered Boolean @default(false)` exclu du comptage. Migration requise.

## 4. Aucune limitation de débit

`main.ts` — ni `@nestjs/throttler` ni `helmet`. `POST /galleries/:slug/access`
accepte un mot de passe de 4 caractères (`galleries.service.ts:147`) sans
compteur d'échecs : 10 000 combinaisons, et le jeton obtenu vaut 14 jours.
`POST /auth/login` n'est pas davantage protégé.

**Corrigé en partie (lot L15).** `@nestjs/throttler` est posé en guard global
(50 requêtes / 10 s, 300 / min) avec des plafonds serrés route par route :
10 essais par minute et 40 par quart d'heure sur `POST /galleries/:slug/access`,
`POST /auth/login` et `POST /auth/change-password` ; 8 par minute sur les codes
de double authentification ; 3 par minute sur l'inscription. Les images ne sont
pas concernées : elles sont servies par des URL signées, directement par le
stockage, sans passer par l'API.

Reste à faire : porter le minimum du mot de passe de galerie de 4 à 6 caractères
(change l'interface de création, donc à faire en même temps qu'un passage sur
le formulaire), et poser `helmet`.

## 5. Changer le mot de passe d'une galerie ne ferme pas les accès en cours

`galleries.service.ts:198` — le jeton ne porte aucun numéro de version et
`tokenAllows` ne relit pas la galerie. Un lien partagé par erreur reste
exploitable 14 jours même après changement du mot de passe.

Correctif : stocker un `accessVersion Int @default(0)` sur la galerie,
l'inclure dans le jeton, le comparer dans `tokenAllows`, et l'incrémenter à
chaque changement de mot de passe. Migration requise.

## 6. L'upload n'est pas transactionnel

`photos/photos.service.ts:38` — les trois envois vers R2 précèdent la création
de la ligne en base, dans une boucle sans `try/catch`. Si R2 tombe à la 7ᵉ photo
d'un lot de 20 : les 6 premières sont en base, les fichiers de la 7ᵉ sont
partiellement écrits et deviennent orphelins (facturés, jamais référencés,
jamais purgés), et le client reçoit un 500 sans savoir que 6 photos sont
pourtant arrivées.

Correctif : traiter chaque photo dans un `try/catch`, supprimer de R2 ce qui a
été écrit en cas d'échec, et renvoyer le détail des réussites et des échecs.

## 7. `ValidationPipe` ne valide rien

`main.ts:12` installe `ValidationPipe({ whitelist: true, transform: true })`,
mais aucun DTO décoré avec `class-validator` n'existe : tous les contrôleurs
reçoivent `Record<string, unknown>` ou une interface TypeScript, effacée à la
compilation. Le pipe n'a donc aucun effet et donne une fausse impression de
sécurité. `class-validator` et `class-transformer` sont des dépendances mortes.

Correctif : soit écrire les DTO, soit retirer le pipe pour ne pas se croire
protégé. La validation réelle est faite à la main, et inégalement.

## 8. `strictNullChecks` est désactivé

`tsconfig.json` — masque des déréférencements nuls réels. Deux ont été trouvés
et corrigés (`applyPayment` sur une galerie absente, `verifyTotp` sur un compte
sans secret). D'autres existent probablement.

Correctif : activer `strictNullChecks` et traiter les erreurs remontées. Chantier
à part entière, à faire avant que la base de code grossisse.

## 9. Incohérences et code mort

- `Payment.paypalId` n'a pas de contrainte `@unique` : rien n'empêche deux
  paiements de partager un identifiant PayPal.
- `Settings.includedPhotos` est exposé dans `policy().defaults` et affiché,
  mais n'est jamais appliqué : `create()` retombe sur `user.defaultIncluded`.
- `User.isAdmin` n'est lu nulle part ; seul `role` sert.
- `Photo.previewKey` est généré et stocké pour chaque photo mais n'est servi
  qu'à l'espace photographe — traitement et stockage payés pour peu d'usage.
- `paypal-rest-sdk` est dans `package.json` et n'est importé nulle part.
- `cookie-parser` est branché alors qu'aucun cookie n'est lu ni écrit.
- `schema.prisma:132` documente `type` comme `BuyExtraPhotos | ExtendGallery`
  alors que `BuyAllPhotos` existe : une faute de frappe tomberait silencieusement
  dans la branche « photos ».

## 10. `npm run start:prod` lancerait un build périmé

La présence de `prisma/seed.ts` fait remonter le `rootDir` inféré par `tsc` :
`npm run build` émet dans `dist/src/main.js`, alors que `start:prod` lance
`dist/main.js`, resté dans une version du 1ᵉʳ mai. Le `Dockerfile` contourne le
problème en ne copiant pas `seed.ts`, donc la production actuelle est saine —
mais tout déploiement par buildpack lancerait une API vieille de sept mois sans
la moindre erreur visible.

**Corrigé (lot L14).** `backend/tsconfig.build.json` fixe `rootDir: "./src"` et
limite la compilation à `src/**/*` : la sortie tombe désormais toujours dans
`dist/main.js`, en local comme dans l'image, et `start:prod` vise un fichier qui
existe. Le même fichier exclut les tests de l'image de production. Vérifié :
`rm -rf dist && npx nest build` produit `dist/main.js` et aucun `*.spec.js`.

Reste à faire : s'assurer qu'aucun `dist/` n'est suivi par git (il est bien dans
`.gitignore`, mais un ancien commit peut encore en contenir).

## 11. `/health` est public

`health.controller.ts` — sans guard. Expose le mode PayPal, l'état de chaque
service et celui de la base. Pratique pour la supervision, mais renseigne aussi
un attaquant sur le moment opportun.

**Corrigé (lot L16).** `/health` ne renvoie plus que `{ status, time }` — ce
dont une sonde de disponibilité a besoin, et rien de plus. Tout le diagnostic
(PayPal, Stripe, courrier, stockage, mode `live`/`sandbox`) est passé sous
`/health/detail`, derrière `JwtAuthGuard` + `SuperAdminGuard`. Aucune page du
frontend n'appelait `/health` : rien à adapter côté client.

---

## Points vérifiés et sains

Ces axes ont été examinés et n'ont rien révélé de grave :

- **Montant calculé côté serveur** : `createOrder` n'accepte aucun montant du
  client ; le total vient de `Photo.price` en base.
- **Photos d'une autre galerie** : `splitSelection`, `confirmSelection` et
  `reorder` filtrent tous sur `galleryId` en plus de la liste d'identifiants.
- **Fuite par les routes publiques** : `findBySlug` retire `password`,
  `clientEmail`, `clientPhone` et `userId` ; `findByGallery` construit un objet
  explicite sans les clés de stockage et ne donne l'original que si la photo est
  débloquée et le téléchargement HD autorisé.
- **Stockage R2** : bucket privé, URL signées à une heure, aucune URL permanente,
  clés construites à partir d'un UUID serveur et jamais du nom de fichier.
- **Injection SQL** : aucune. Tout passe par Prisma ; le seul SQL brut est un
  `SELECT 1` sans paramètre.
- **Injection dans le filigrane SVG** : les caractères dangereux sont retirés.
