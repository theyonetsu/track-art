import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

/**
 * Trois jetons sont signés avec le même secret : session photographe, accès
 * galerie (`kind: 'gallery-access'`) et étape 2FA (`kind: 'totp-pending'`).
 * Seul le premier ouvre l'espace photographe. Le défaut d'origine renvoyait le
 * contenu du jeton tel quel, ce qui transformait un jeton de galerie — obtenu
 * par n'importe quel visiteur — en session valide.
 */
describe('JwtStrategy.validate', () => {
  const utilisateur = { id: 'u1', email: 'a@b.fr', role: 'USER' };
  const prisma = { user: { findUnique: jest.fn() } } as any;
  let strategy: JwtStrategy;

  beforeEach(() => {
    process.env.JWT_ACCESS_SECRET = 'test-secret';
    prisma.user.findUnique.mockReset();
    strategy = new JwtStrategy(prisma);
  });

  it('accepte une session photographe et relit le rôle en base', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...utilisateur, role: 'SUPERADMIN' });
    await expect(strategy.validate({ sub: 'u1', role: 'USER' })).resolves.toEqual({
      sub: 'u1', email: 'a@b.fr', role: 'SUPERADMIN',
    });
  });

  it('refuse un jeton d\'accès galerie', async () => {
    await expect(strategy.validate({ kind: 'gallery-access', galleryId: 'g1' }))
      .rejects.toThrow(UnauthorizedException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('refuse un jeton 2FA intermédiaire', async () => {
    await expect(strategy.validate({ kind: 'totp-pending', sub: 'u1' }))
      .rejects.toThrow(UnauthorizedException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('refuse un jeton sans identifiant', async () => {
    await expect(strategy.validate({ role: 'USER' })).rejects.toThrow(UnauthorizedException);
    await expect(strategy.validate({ sub: '' })).rejects.toThrow(UnauthorizedException);
    await expect(strategy.validate({ sub: 42 })).rejects.toThrow(UnauthorizedException);
    await expect(strategy.validate(null)).rejects.toThrow(UnauthorizedException);
  });

  it('refuse un compte supprimé entre-temps', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(strategy.validate({ sub: 'u1' })).rejects.toThrow(UnauthorizedException);
  });
});
