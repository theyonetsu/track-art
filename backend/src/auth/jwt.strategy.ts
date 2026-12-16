import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_ACCESS_SECRET,
    });
  }

  /**
   * Trois jetons différents sont signés avec ce secret : la session d'un
   * photographe, l'accès à une galerie protégée (`kind: 'gallery-access'`) et
   * l'étape intermédiaire de double authentification (`kind: 'totp-pending'`).
   * Seul le premier ouvre l'espace photographe.
   *
   * L'ancienne version renvoyait le contenu du jeton tel quel. Un jeton de
   * galerie — que n'importe qui obtient sur une galerie sans mot de passe —
   * devenait donc une session valide, avec `sub` indéfini : les filtres de
   * propriété s'évaporaient et toutes les galeries de la plateforme devenaient
   * lisibles et modifiables.
   */
  async validate(payload: any) {
    if (!payload || typeof payload !== 'object') throw new UnauthorizedException();
    if (payload.kind) throw new UnauthorizedException("Ce jeton n'ouvre pas l'espace photographe.");
    if (typeof payload.sub !== 'string' || !payload.sub) throw new UnauthorizedException();

    // Un compte supprimé ne doit pas rester utilisable jusqu'à l'expiration du jeton.
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true },
    });
    if (!user) throw new UnauthorizedException('Compte introuvable.');

    // Le rôle fait foi en base, pas dans le jeton : une rétrogradation prend
    // effet immédiatement au lieu d'attendre 12 h.
    return { sub: user.id, email: user.email, role: user.role };
  }
}
