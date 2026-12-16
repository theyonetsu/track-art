/**
 * Tests unitaires du backend.
 *
 * Portée volontairement restreinte aux règles métier qui, si elles cassent,
 * coûtent de l'argent ou exposent les données d'un autre photographe :
 * cloisonnement par propriétaire, filtrage des jetons, découpe des photos
 * incluses / payantes, calcul de la commission, contrôle du montant encaissé.
 * Aucun test ne touche une vraie base ni le réseau.
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }] },
  setupFiles: ['<rootDir>/../test/env.ts'],
  moduleNameMapper: { '^bcrypt$': '<rootDir>/../test/bcrypt-mock.js' },
  collectCoverageFrom: ['**/*.ts', '!**/*.module.ts', '!main.ts'],
};
