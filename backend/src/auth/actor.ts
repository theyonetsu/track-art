import { ForbiddenException } from '@nestjs/common';

/** Identité d'un appelant authentifié comme photographe ou super-admin. */
export type Actor = { sub: string; role: string };

/**
 * Filtre de propriété pour les requêtes Prisma.
 *
 * Écrire `{ userId: actor.sub }` directement est un piège : quand `sub` vaut
 * `undefined`, Prisma **ignore la clé** et le filtre disparaît silencieusement.
 * Un findMany censé rendre « mes galeries » rend alors celles de tout le monde.
 * C'est exactement ce qui est arrivé ici : un jeton d'accès galerie, signé avec
 * le même secret et sans `sub`, passait le guard et vidait le filtre.
 *
 * On refuse donc explicitement un acteur sans identifiant, au lieu de laisser
 * Prisma décider. La ceinture, en plus des bretelles posées dans JwtStrategy.
 */
export function ownerWhere(actor: Actor | undefined | null) {
  if (actor?.role === 'SUPERADMIN') return {};
  if (!actor?.sub || typeof actor.sub !== 'string') {
    throw new ForbiddenException('Jeton invalide pour cette opération.');
  }
  return { userId: actor.sub };
}

/** Même garde, quand on a besoin de l'identifiant seul. */
export function requireUserId(actor: Actor | undefined | null) {
  if (!actor?.sub || typeof actor.sub !== 'string') {
    throw new ForbiddenException('Jeton invalide pour cette opération.');
  }
  return actor.sub;
}
