# Audit du 16 décembre 2026 — défauts résiduels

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

Correctif : `@nestjs/throttler` global, plus une limite spécifique sur
`access` et `login`. Porter le minimum du mot de passe de galerie à 6
caractères.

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

Correctif : fixer `rootDir` et `outDir` explicitement, et supprimer `dist/` du
dépôt.

## 11. `/health` est public

`health.controller.ts` — sans guard. Expose le mode PayPal, l'état de chaque
service et celui de la base. Pratique pour la supervision, mais renseigne aussi
un attaquant sur le moment opportun.

Correctif : garder la sonde publique minimale (`{status}`) et réserver le détail
à un appel authentifié.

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
