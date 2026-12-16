/*
 * bcrypt est une dépendance native. Les tests unitaires ne vérifient pas le
 * hachage lui-même (c'est le travail de la bibliothèque) mais ils importent
 * indirectement des services qui la chargent. On la remplace donc par un
 * double déterministe : les tests restent utilisables sur n'importe quelle
 * machine, quel que soit le binaire compilé présent dans node_modules.
 */
module.exports = {
  hash: async (clair) => `hache:${clair}`,
  hashSync: (clair) => `hache:${clair}`,
  compare: async (clair, hache) => hache === `hache:${clair}`,
  compareSync: (clair, hache) => hache === `hache:${clair}`,
  genSalt: async () => 'sel',
  genSaltSync: () => 'sel',
};
