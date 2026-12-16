import { Injectable, UnauthorizedException, ConflictException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import * as speakeasy from 'speakeasy';
import * as qrcode from 'qrcode';

export type JwtPayload = { sub: string; email: string; role: string };

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  async register(data: { email: string; password: string; name?: string; studioName?: string; phone?: string }) {
    const email = (data.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Adresse email invalide');
    if (!data.password || data.password.length < 8) throw new BadRequestException('Le mot de passe doit contenir au moins 8 caractères');
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Un compte existe déjà avec cet email');
    const hash = await bcrypt.hash(data.password, 12);
    const user = await this.prisma.user.create({
      data: {
        email,
        password: hash,
        role: 'PHOTOGRAPHER',
        name: data.name?.trim() || null,
        studioName: data.studioName?.trim() || null,
        phone: data.phone?.trim() || null,
      },
    });
    return this.login(user);
  }

  async validateUser(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: (email ?? '').trim().toLowerCase() } });
    if (!user) throw new UnauthorizedException('Identifiants invalides');
    const valid = await bcrypt.compare(password ?? '', user.password);
    if (!valid) throw new UnauthorizedException('Identifiants invalides');
    return user;
  }

  /**
   * La double authentification était décorative : le jeton de session complet
   * était délivré dès le mot de passe validé, et l'écran du code n'était qu'un
   * affichage. Qui avait le mot de passe ignorait l'étape et utilisait le
   * jeton. Désormais, quand la 2FA est active, login ne rend qu'un jeton
   * intermédiaire (`kind: 'totp-pending'`, 5 minutes) que JwtStrategy refuse
   * pour l'espace photographe : seul verifyTotp l'échange contre une session.
   */
  async login(user: { id: string; email: string; role: string; totpEnabled: boolean; name?: string | null; studioName?: string | null }) {
    if (user.totpEnabled) {
      return {
        totpEnabled: true,
        totp_token: this.jwt.sign({ sub: user.id, kind: 'totp-pending' }, { expiresIn: '5m' }),
      };
    }
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
    return {
      access_token: this.jwt.sign(payload),
      totpEnabled: false,
      user: { id: user.id, email: user.email, role: user.role, name: user.name ?? null, studioName: user.studioName ?? null },
    };
  }

  /** Deuxième étape de connexion : le code échange le jeton intermédiaire. */
  async loginWithTotp(totpToken: string, code: string) {
    let payload: { sub?: string; kind?: string };
    try {
      payload = this.jwt.verify(totpToken) as { sub?: string; kind?: string };
    } catch {
      throw new UnauthorizedException('Session de connexion expirée. Reconnectez-vous.');
    }
    if (payload.kind !== 'totp-pending' || !payload.sub) throw new UnauthorizedException('Jeton invalide');

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user?.totpSecret) throw new UnauthorizedException('Double authentification non configurée');
    const valid = speakeasy.totp.verify({ secret: user.totpSecret, encoding: 'ascii', token: code ?? '', window: 1 });
    if (!valid) throw new UnauthorizedException('Code 2FA invalide');

    const jwtPayload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
    return {
      access_token: this.jwt.sign(jwtPayload),
      user: { id: user.id, email: user.email, role: user.role, name: user.name ?? null, studioName: user.studioName ?? null },
    };
  }

  async changePassword(userId: string, current: string, next: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const valid = await bcrypt.compare(current ?? '', user.password);
    if (!valid) throw new UnauthorizedException('Mot de passe actuel incorrect');
    if (!next || next.length < 8) throw new BadRequestException('Le nouveau mot de passe doit contenir au moins 8 caractères');
    await this.prisma.user.update({ where: { id: userId }, data: { password: await bcrypt.hash(next, 12) } });
    return { success: true };
  }

  async setupTotp(userId: string) {
    const secret = speakeasy.generateSecret({ name: 'Track.Art', length: 32 });
    await this.prisma.user.update({ where: { id: userId }, data: { totpSecret: secret.ascii } });
    const qr = await qrcode.toDataURL(secret.otpauth_url);
    return { qr, secret: secret.ascii };
  }

  /** Active la 2FA après avoir prouvé que l'appareil génère bien les codes. */
  async verifyTotp(userId: string, token: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.totpSecret) throw new BadRequestException("Commencez par générer un QR code avant de valider un code.");
    const valid = speakeasy.totp.verify({ secret: user.totpSecret, encoding: 'ascii', token: token ?? '', window: 1 });
    if (!valid) throw new UnauthorizedException('Code 2FA invalide');
    await this.prisma.user.update({ where: { id: userId }, data: { totpEnabled: true } });
    return { success: true };
  }
}
