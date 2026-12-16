import { ForbiddenException } from '@nestjs/common';
import { ownerWhere, requireUserId } from './actor';

/**
 * Défaut d'origine : `{ userId: actor?.sub }` avec un `sub` indéfini.
 * Prisma ignore une clé dont la valeur vaut `undefined`, donc le filtre de
 * propriété disparaissait et un jeton de galerie rendait visibles les galeries
 * de tous les photographes. Ces tests verrouillent le comportement attendu.
 */
describe('ownerWhere', () => {
  it('limite la requête au propriétaire', () => {
    expect(ownerWhere({ sub: 'u1', role: 'USER' })).toEqual({ userId: 'u1' });
  });

  it('ne filtre pas pour un super-admin', () => {
    expect(ownerWhere({ sub: 'u1', role: 'SUPERADMIN' })).toEqual({});
  });

  it('refuse un acteur sans identifiant au lieu de rendre un filtre vide', () => {
    expect(() => ownerWhere({ sub: undefined as any, role: 'USER' })).toThrow(ForbiddenException);
    expect(() => ownerWhere(undefined)).toThrow(ForbiddenException);
    expect(() => ownerWhere(null)).toThrow(ForbiddenException);
    expect(() => ownerWhere({} as any)).toThrow(ForbiddenException);
  });

  it('refuse un identifiant qui n\'est pas une chaîne', () => {
    expect(() => ownerWhere({ sub: 42 as any, role: 'USER' })).toThrow(ForbiddenException);
    expect(() => ownerWhere({ sub: {} as any, role: 'USER' })).toThrow(ForbiddenException);
  });

  it('ne rend jamais un objet vide pour un compte ordinaire', () => {
    const where = ownerWhere({ sub: 'u1', role: 'USER' });
    expect(Object.keys(where)).toHaveLength(1);
  });
});

describe('requireUserId', () => {
  it('rend l\'identifiant', () => {
    expect(requireUserId({ sub: 'u1', role: 'USER' })).toBe('u1');
  });

  it('refuse un super-admin sans identifiant', () => {
    expect(() => requireUserId({ sub: undefined as any, role: 'SUPERADMIN' })).toThrow(ForbiddenException);
  });
});
