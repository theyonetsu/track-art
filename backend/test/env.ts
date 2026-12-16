/*
 * Environnement minimal des tests.
 *
 * Sans ça, monter le module complet échoue avec « JwtStrategy requires a secret
 * or key » : en local le fichier .env fournit JWT_ACCESS_SECRET, pas sur un
 * serveur d'intégration continue. Le test passait donc sur la machine de
 * développement et échouait une fois poussé — exactement ce qu'un test ne doit
 * jamais faire.
 *
 * Ces valeurs sont factices et ne servent qu'au câblage : aucun test ne signe
 * ni ne vérifie un vrai jeton avec elles.
 */
process.env.JWT_ACCESS_SECRET ??= 'secret-de-test';
process.env.JWT_REFRESH_SECRET ??= 'secret-de-test';
process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
process.env.APP_URL ??= 'http://localhost:3000';
